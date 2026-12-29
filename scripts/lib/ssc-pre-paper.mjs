export function paperQuestions(paper) {
  if (paper.questions?.length !== 30)
    throw new Error("The paper must contain exactly 30 questions.");
  const texts = new Set();
  return paper.questions.map((question, order) => {
    if (
      !question.section?.trim() ||
      !question.text?.trim() ||
      !question.explanation?.trim() ||
      question.options?.length !== 4 ||
      new Set(question.options).size !== 4 ||
      question.options.some(
        (text) => typeof text !== "string" || !text.trim(),
      ) ||
      !Number.isInteger(question.correct_option) ||
      question.correct_option < 0 ||
      question.correct_option > 3
    )
      throw new Error(`Question ${order + 1} is incomplete.`);
    const text = `[${question.section}]\n${question.text}`;
    if (texts.has(text))
      throw new Error("The paper contains a repeated question.");
    texts.add(text);
    return {
      text,
      answer_type: "single",
      marks: paper.marks_per_question,
      negative_marks: paper.negative_marks,
      explanation: question.explanation,
      order,
      options: question.options.map((text, index) => ({
        text,
        is_correct: index === question.correct_option,
        order: index,
      })),
    };
  });
}

async function allPages(api, path, filter) {
  const records = [];
  for (let page = 1; page <= 1000; page += 1) {
    const params = new URLSearchParams({
      page: String(page),
      per_page: "100",
      sort: "id",
      ...(filter ? { filter } : {}),
    });
    const response = await api("GET", `${path}?${params}`);
    if (!Array.isArray(response.data) || !response.info)
      throw new Error("Unexpected list response during upload.");
    records.push(...response.data);
    if (!response.info.more_records) return records;
    if (!response.data.length)
      throw new Error(
        "The API returned an empty page but reported more records.",
      );
  }
  throw new Error("The API did not finish paginating.");
}

function sameQuestion(actual, expected) {
  return (
    actual.text === expected.text &&
    actual.answer_type === "single" &&
    Number(actual.marks) === Number(expected.marks) &&
    Number(actual.negative_marks) === Number(expected.negative_marks) &&
    actual.explanation === expected.explanation &&
    actual.order === expected.order &&
    !actual.image &&
    Array.isArray(actual.options) &&
    actual.options.length === 4 &&
    actual.options.every(
      (option, index) =>
        !option.image &&
        option.text === expected.options[index].text &&
        option.is_correct === expected.options[index].is_correct &&
        option.order === index,
    )
  );
}

/** Upload only this user's matching draft. Never publish, delete or replace existing questions. */
export async function uploadPaper(
  api,
  paper,
  { resumeId, onProgress = () => {} } = {},
) {
  const questions = paperQuestions(paper);
  const identity = (await api("GET", "/permission/me")).data;
  if (
    identity?.is_admin !== true ||
    !Number.isSafeInteger(identity.id) ||
    identity.id < 1
  )
    throw new Error("An authenticated UAT Admin account is required.");
  let category;
  if (!resumeId) {
    const categories = await allPages(
      api,
      "/test-series/categories",
      "is_active:eq:true",
    );
    category = categories.find(
      (item) =>
        item.name.trim().toLowerCase() === paper.category_name.toLowerCase(),
    );
    if (!category) {
      const existing = await allPages(
        api,
        "/test-series/categories",
        `name:eq:${paper.category_name}`,
      );
      if (existing.length)
        throw new Error(
          `The ${paper.category_name} category is inactive. Activate it in Admin first.`,
        );
      await api("POST", "/test-series/categories", {
        name: paper.category_name,
        description: "Staff Selection Commission exam preparation.",
        is_active: true,
      });
      category = (
        await allPages(
          api,
          "/test-series/categories",
          `name:eq:${paper.category_name}`,
        )
      ).find((item) => item.is_active);
      if (!category)
        throw new Error(
          "Category created, but its ID could not be confirmed. Retry the upload.",
        );
    }
  }
  const findDrafts = () =>
    allPages(
      api,
      "/test-series/series",
      `name:eq:${paper.name},created_by:eq:${identity.id}`,
    );
  let record;
  if (resumeId)
    record = (await api("GET", `/test-series/series/${resumeId}`)).data;
  else {
    let candidates = await findDrafts();
    if (candidates.length > 1)
      throw new Error(
        "Multiple matching tests exist. Use --resume-id with the intended draft ID.",
      );
    if (!candidates.length) {
      const subCategoryName = "SSC CGL Tier-I Practice";
      const findSubCategories = () =>
        allPages(
          api,
          "/test-series/sub-categories",
          `category:eq:${category.id},created_by:eq:${identity.id},name:eq:${subCategoryName}`,
        );
      let subCategories = await findSubCategories();
      if (!subCategories.length) {
        await api("POST", "/test-series/sub-categories", {
          category: category.id,
          name: subCategoryName,
          description: "Original SSC CGL Tier-I practice papers.",
          order: 0,
        });
        subCategories = await findSubCategories();
      }
      const subCategory = subCategories.length === 1 ? subCategories[0] : null;
      if (
        !subCategory?.is_active ||
        subCategory.created_by?.id !== identity.id ||
        subCategory.category?.id !== category.id
      )
        throw new Error(
          "An active owned SSC subcategory could not be confirmed. Review subcategories in Admin before retrying.",
        );
      await api("POST", "/test-series/series", {
        name: paper.name,
        description: paper.description,
        sub_category: subCategory.id,
        duration_minutes: paper.duration_minutes,
        is_active: true,
        is_published: false,
      });
      candidates = await findDrafts();
    }
    if (candidates.length !== 1)
      throw new Error(
        "The new draft ID could not be confirmed. Inspect Admin before retrying.",
      );
    record = (await api("GET", `/test-series/series/${candidates[0].id}`)).data;
  }
  if (
    !Number.isSafeInteger(record?.id) ||
    record.created_by?.id !== identity.id ||
    record.name !== paper.name ||
    record.description !== paper.description ||
    record.duration_minutes !== paper.duration_minutes ||
    (category && record.category?.id !== category.id)
  )
    throw new Error(
      "This draft does not match the requested paper and creator. No questions were changed.",
    );
  onProgress({ stage: "draft", id: record.id });
  const existing = await allPages(
    api,
    "/test-series/questions",
    `test_series:eq:${record.id}`,
  );
  const seen = new Set();
  for (const question of existing) {
    if (
      !questions[question.order] ||
      seen.has(question.order) ||
      !sameQuestion(question, questions[question.order])
    )
      throw new Error(
        `Draft ${record.id} contains different or duplicate questions. No existing question was changed.`,
      );
    seen.add(question.order);
  }
  if (record.is_published && seen.size !== 30)
    throw new Error(
      `Test ${record.id} is published and incomplete. Unpublish and review it in Admin before uploading.`,
    );
  for (const question of questions) {
    if (!seen.has(question.order)) {
      await api("POST", "/test-series/questions", {
        ...question,
        test_series: record.id,
      });
    }
    onProgress({
      stage: "question",
      id: record.id,
      completed: question.order + 1,
      total: 30,
    });
  }
  const verified = await allPages(
    api,
    "/test-series/questions",
    `test_series:eq:${record.id}`,
  );
  if (
    verified.length !== 30 ||
    new Set(verified.map((question) => question.order)).size !== 30 ||
    verified.some(
      (question) =>
        !questions[question.order] ||
        !sameQuestion(question, questions[question.order]),
    )
  )
    throw new Error(
      `Could not verify all 30 questions in draft ${record.id}. Retry with --resume-id ${record.id}.`,
    );
  const final = (await api("GET", `/test-series/series/${record.id}`)).data;
  if (final.question_count !== 30)
    throw new Error(
      `The API question count for test ${record.id} has not reached 30. Inspect the draft before publishing.`,
    );
  return {
    id: record.id,
    questions: verified.length,
    is_published: final.is_published,
  };
}
