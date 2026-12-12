import api from "@/lib/axios";
import axios from "axios";
import { API } from "@/constants/api";
import type { MentorDirectoryParams } from "@/lib/mentor-directory";

export interface CourseOption {
  id: number;
  name: string;
  description?: string;
}

export interface QualificationOption {
  id: number;
  degree_name: string;
}

export interface DocumentNameOption {
  id: number;
  name: string;
}

export interface TeachingModeOption {
  id: number;
  name: string;
}

export type ReferenceLookupType = "courses" | "qualifications" | "teaching-modes";
export type ReferenceLookupRecord = CourseOption | QualificationOption | TeachingModeOption;

export interface ReferenceLookupPage {
  records: ReferenceLookupRecord[];
  page: number;
  perPage: number;
  moreRecords: boolean;
  totalRecords: number | null;
}

export interface MentorDirectoryPage {
  profiles: MentorDirectoryEntry[];
  page: number;
  perPage: number;
  moreRecords: boolean;
  totalRecords: number | null;
}

interface ListResponse<T> {
  data: T[];
}

interface PaginatedListResponse<T> extends ListResponse<T> {
  info: { page: number; per_page: number; more_records: boolean; total_records?: number };
}

export interface MentorProfileUserRef {
  id: number;
  name: string;
}

/** Returned in place of `user` when the mentor hasn't created a profile yet. */
export interface MentorProfileBasicUser {
  id: number;
  email: string;
  phone: string;
  first_name: string;
  last_name: string;
}

export interface MentorProfileRecord {
  id: number;
  is_verified: boolean;
  is_available?: boolean;
  created_t: string;
  modified_t: string;
  profile_pic: string | null;
  banner: string | null;
  gender: string;
  date_of_birth: string;
  identity_verification: string | null;
  temp_address: string;
  permanent_address: string;
  city: string;
  state: string;
  country: string;
  total_expierence_in_years: number | null;
  expertise: string;
  about: string;
  created_by: MentorProfileUserRef | null;
  modified_by: MentorProfileUserRef | null;
  user: MentorProfileBasicUser;
  identity_verification_name: DocumentNameOption | null;
  courses_can_teach: CourseOption[];
  teaching_modes?: TeachingModeOption[];
  highest_qualification: number[];
}

/* ── /mentor/all: public directory (different shape from /mentor/profile) ── */

export interface MentorAllQualification {
  id: number;
  name: string;
}

export interface MentorAllProfile {
  id: number;
  is_verified: boolean;
  is_available?: boolean;
  created_t: string;
  modified_t: string;
  profile_pic: string | null;
  banner: string | null;
  gender: string;
  date_of_birth: string;
  identity_verification: string | null;
  temp_address: string;
  permanent_address: string;
  city: string;
  state: string;
  country: string;
  total_expierence_in_years: number | null;
  expertise: string;
  about: string;
  created_by: MentorProfileUserRef | null;
  modified_by: MentorProfileUserRef | null;
  user: number;
  identity_verification_name: DocumentNameOption | null;
  courses_can_teach: CourseOption[];
  teaching_modes?: TeachingModeOption[];
  highest_qualification: MentorAllQualification[];
}

export interface MentorDirectoryEntry {
  id: number;
  profile: MentorAllProfile | null;
  total_rating: number;
  is_liked: boolean;
  is_rated: boolean;
  is_mentor_contacted?: boolean;
  enquiry_status?: string | null;
  email: string;
  phone: string;
  first_name: string | null;
  last_name: string | null;
  profile_type: string;
  rating_sum: number;
  rating_count: number;
  total_likes: number;
}

export interface MentorCommentUserRef {
  id: number;
  name: string;
}

export interface MentorComment {
  id: number;
  is_editable: boolean;
  created_t: string;
  modified_t: string;
  is_edited: boolean;
  comment: string;
  created_by: MentorCommentUserRef | null;
  modified_by: MentorCommentUserRef | null;
  mentor: MentorCommentUserRef;
  commented_by: MentorCommentUserRef | null;
  parent: number | null;
}

interface MentorCommentListResponse {
  data: MentorComment[];
  info: {
    page: number;
    per_page: number;
    more_records: boolean;
    total_records?: number;
  };
}

export interface MentorProfilePayload {
  teaching_modes?: number[];
  is_available?: boolean;
  profile_pic?: File;
  banner?: File;
  gender: string;
  date_of_birth: string;
  temp_address: string;
  permanent_address: string;
  city: string;
  state: string;
  country: string;
  total_expierence_in_years: number;
  expertise: string;
  about: string;
  courses_can_teach: number[];
  highest_qualification: number[];
  identity_verification?: File;
  identity_verification_name?: number;
}

function extractErrorMessage(error: unknown, fallback: string): string {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data;
    if (data && typeof data === "object") {
      const firstFieldError = Object.values(data as Record<string, unknown>).find(
        (v) => Array.isArray(v) && v.length > 0,
      ) as string[] | undefined;
      if (firstFieldError) return firstFieldError[0];
    }
    return data?.detail || data?.message || data?.error || fallback;
  }
  return fallback;
}

class MentorService {
  private myProfileSession: string | null = null;
  private myProfileRequest: Promise<{
    profile: MentorProfileRecord | null;
    basicUser: MentorProfileBasicUser | null;
  }> | null = null;

  async getReferencePage(type: ReferenceLookupType, page = 1, signal?: AbortSignal, search = ""): Promise<ReferenceLookupPage> {
    const endpoints = {
      courses: API.COMMON_COURSES,
      qualifications: API.COMMON_QUALIFICATION,
      "teaching-modes": API.COMMON_TEACHING_MODE,
    };
    const query = search.trim();
    if (/[:,]/.test(query)) throw new Error("Search for one name without commas or colons.");
    const field = type === "qualifications" ? "degree_name" : "name";
    const response = await api.get<PaginatedListResponse<ReferenceLookupRecord>>(endpoints[type], {
      params: { page, per_page: 10, sort: "id", ...(query ? { filter: `${field}:contains:${query}` } : {}) }, signal,
    });
    const { data, info } = response.data;
    return {
      records: data,
      page: info.page,
      perPage: info.per_page,
      moreRecords: info.more_records,
      totalRecords: info.total_records ?? null,
    };
  }

  async getQualifications(): Promise<QualificationOption[]> {
    const res = await api.get<ListResponse<QualificationOption>>(API.COMMON_QUALIFICATION);
    return res.data.data;
  }

  async getDocumentNames(): Promise<DocumentNameOption[]> {
    const res = await api.get<ListResponse<DocumentNameOption>>(API.COMMON_DOCUMENT_NAME);
    return res.data.data;
  }

  async getCourses(): Promise<CourseOption[]> {
    const res = await api.get<ListResponse<CourseOption>>(API.COMMON_COURSES);
    return res.data.data;
  }

  async getTeachingModes(signal?: AbortSignal): Promise<TeachingModeOption[]> {
    const records: TeachingModeOption[] = [];
    for (let page = 1; ; page += 1) {
      const response = await api.get<PaginatedListResponse<TeachingModeOption>>(API.COMMON_TEACHING_MODE, {
        params: { page, per_page: 200, sort: "id" }, signal,
      });
      records.push(...response.data.data);
      if (!response.data.info.more_records || response.data.data.length === 0) return records;
    }
  }

  async createTeachingMode(payload: { name: string }): Promise<void> {
    try {
      await api.post(API.COMMON_TEACHING_MODE, payload);
    } catch (error) {
      throw new Error(extractErrorMessage(error, "Unable to create teaching mode."));
    }
  }

  async updateTeachingMode(id: number, payload: { name: string }): Promise<void> {
    try {
      await api.patch(`${API.COMMON_TEACHING_MODE}/${id}`, payload);
    } catch (error) {
      throw new Error(extractErrorMessage(error, "Unable to update teaching mode."));
    }
  }

  async deleteTeachingMode(id: number): Promise<void> {
    try {
      await api.delete(`${API.COMMON_TEACHING_MODE}/${id}`);
    } catch (error) {
      throw new Error(extractErrorMessage(error, "Unable to delete teaching mode."));
    }
  }

  async createCourse(payload: { name: string; description: string }): Promise<void> {
    try {
      await api.post(API.COMMON_COURSES, payload);
    } catch (error) {
      throw new Error(extractErrorMessage(error, "Unable to create course."));
    }
  }

  async createQualification(payload: { degree_name: string }): Promise<void> {
    try {
      await api.post(API.COMMON_QUALIFICATION, payload);
    } catch (error) {
      throw new Error(extractErrorMessage(error, "Unable to create qualification."));
    }
  }

  async updateCourse(id: number, payload: { name: string; description: string }): Promise<void> {
    try {
      await api.patch(`${API.COMMON_COURSES}/${id}`, payload);
    } catch (error) {
      throw new Error(extractErrorMessage(error, "Unable to update course."));
    }
  }

  async updateQualification(id: number, payload: { degree_name: string }): Promise<void> {
    try {
      await api.patch(`${API.COMMON_QUALIFICATION}/${id}`, payload);
    } catch (error) {
      throw new Error(extractErrorMessage(error, "Unable to update qualification."));
    }
  }

  async deleteCourse(id: number): Promise<void> {
    try {
      await api.delete(`${API.COMMON_COURSES}/${id}`);
    } catch (error) {
      throw new Error(extractErrorMessage(error, "Unable to delete course."));
    }
  }

  async deleteQualification(id: number): Promise<void> {
    try {
      await api.delete(`${API.COMMON_QUALIFICATION}/${id}`);
    } catch (error) {
      throw new Error(extractErrorMessage(error, "Unable to delete qualification."));
    }
  }

  async getDirectoryCourses(signal?: AbortSignal): Promise<CourseOption[]> {
    const courses: CourseOption[] = [];
    let page = 1;
    let moreRecords = true;
    while (moreRecords) {
      const res = await api.get<PaginatedListResponse<CourseOption>>(API.COMMON_COURSES, {
        params: { page, per_page: 200, sort: "name,id" },
        signal,
      });
      courses.push(...res.data.data);
      moreRecords = res.data.info.more_records && res.data.data.length > 0;
      page += 1;
    }
    return courses;
  }

  async getDirectoryPage(params: MentorDirectoryParams, signal?: AbortSignal): Promise<MentorDirectoryPage> {
    const res = await api.get<PaginatedListResponse<MentorDirectoryEntry>>(API.MENTOR_ALL_PROFILES, {
      params,
      signal,
    });
    return { profiles: res.data.data, moreRecords: res.data.info.more_records,
      page: res.data.info.page, perPage: res.data.info.per_page,
      totalRecords: res.data.info.total_records ?? null };
  }

  async setVerification(mentorId: number, isVerified: boolean): Promise<void> {
    try {
      // Verification takes the user id from /mentor/all, not profile.id.
      await api.patch(`${API.MENTOR_VERIFY}/${mentorId}`, { is_verified: isVerified });
    } catch (error) {
      throw new Error(extractErrorMessage(error, "Unable to update teacher verification."));
    }
  }

  async downloadIdentityDocument(mentorId: number): Promise<Blob> {
    try {
      const response = await api.get<Blob>(`${API.MENTOR_DOCUMENT}/${mentorId}`, {
        responseType: "blob",
      });
      return response.data;
    } catch {
      throw new Error("Unable to download the identity document. Please try again.");
    }
  }

  async getProfiles(): Promise<MentorProfileRecord[]> {
    const res = await api.get<{ data: MentorProfileRecord[] | { id: null; user: MentorProfileBasicUser } }>(
      API.MENTOR_PROFILE,
    );
    return Array.isArray(res.data.data) ? res.data.data : [];
  }

  /**
   * Before a mentor has created a profile, the API returns `{ id: null, user: {...basic user fields} }`
   * instead of a list — this fetches that in one call so the create form can prefill name/email.
   */
  getMyProfile(): Promise<{ profile: MentorProfileRecord | null; basicUser: MentorProfileBasicUser | null }> {
    const session = typeof window === "undefined" ? null : window.localStorage.getItem("authSessionId");
    if (session !== this.myProfileSession) {
      this.myProfileRequest = null;
      this.myProfileSession = session;
    }
    if (!this.myProfileRequest) {
      this.myProfileRequest = api
        .get<{ data: MentorProfileRecord[] | { id: null; user: MentorProfileBasicUser } }>(
          API.MENTOR_PROFILE,
        )
        .then((res) => {
          const data = res.data.data;
          if (Array.isArray(data)) {
            return { profile: data[0] ?? null, basicUser: null };
          }
          return { profile: null, basicUser: data?.user ?? null };
        })
        .finally(() => {
          if (this.myProfileSession === session) this.myProfileRequest = null;
        });
    }
    return this.myProfileRequest;
  }

  async getAllProfiles(options?: { page?: number; perPage?: number; sort?: string }): Promise<MentorDirectoryEntry[]> {
    const res = await api.get<ListResponse<MentorDirectoryEntry>>(API.MENTOR_ALL_PROFILES, {
      params: options
        ? { page: options.page ?? 1, per_page: options.perPage ?? 6, sort: options.sort }
        : undefined,
    });
    return res.data.data;
  }

  async getProfileById(mentorId: number, signal?: AbortSignal): Promise<MentorDirectoryEntry | null> {
    const res = await api.get<ListResponse<MentorDirectoryEntry>>(API.MENTOR_ALL_PROFILES, {
      params: { filter: `id:eq:${mentorId}` },
      signal,
    });
    return res.data.data.find((entry) => entry.id === mentorId) ?? null;
  }

  async getMentorComments(mentorId: number, page = 1): Promise<{
    comments: MentorComment[];
    page: number;
    moreRecords: boolean;
    perPage: number;
    totalRecords: number | null;
  }> {
    const res = await api.get<MentorCommentListResponse>(API.MENTOR_COMMENTS, {
      params: {
        filter: `mentor:eq:${mentorId}`,
        sort: "-created_t",
        page,
        per_page: 10,
      },
    });
    return {
      comments: res.data.data,
      page: res.data.info.page,
      moreRecords: res.data.info.more_records,
      perPage: res.data.info.per_page,
      totalRecords: res.data.info.total_records ?? null,
    };
  }

  async addMentorComment(mentorId: number, comment: string): Promise<void> {
    try {
      await api.post(API.MENTOR_COMMENTS_CREATE, { comment, mentor: mentorId });
    } catch (error) {
      throw new Error(extractErrorMessage(error, "Unable to post comment."));
    }
  }

  async updateMentorComment(commentId: number, comment: string): Promise<void> {
    try {
      await api.patch(`${API.MENTOR_COMMENTS_CREATE}/${commentId}`, { comment });
    } catch (error) {
      throw new Error(extractErrorMessage(error, "Unable to update comment."));
    }
  }

  private buildProfileFormData(payload: MentorProfilePayload): FormData {
    const formData = new FormData();
    if (payload.profile_pic) {
      formData.append("profile_pic", payload.profile_pic);
    }
    if (payload.banner) {
      formData.append("banner", payload.banner);
    }
    formData.append("gender", payload.gender);
    formData.append("date_of_birth", payload.date_of_birth);
    formData.append("temp_address", payload.temp_address);
    formData.append("permanent_address", payload.permanent_address);
    formData.append("city", payload.city);
    formData.append("state", payload.state);
    formData.append("country", payload.country);
    formData.append("total_expierence_in_years", String(payload.total_expierence_in_years));
    formData.append("expertise", payload.expertise);
    formData.append("about", payload.about);
    if (payload.is_available !== undefined) {
      formData.append("is_available", String(payload.is_available));
    }
    payload.courses_can_teach.forEach((id) => formData.append("courses_can_teach", String(id)));
    payload.highest_qualification.forEach((id) => formData.append("highest_qualification", String(id)));
    payload.teaching_modes?.forEach((id) => formData.append("teaching_modes", String(id)));
    if (payload.identity_verification) {
      formData.append("identity_verification", payload.identity_verification);
    }
    if (payload.identity_verification_name) {
      formData.append("identity_verification_name", String(payload.identity_verification_name));
    }
    return formData;
  }

  async createProfile(payload: MentorProfilePayload) {
    try {
      const res = await api.post(API.MENTOR_PROFILE, this.buildProfileFormData(payload), {
        headers: { "Content-Type": "multipart/form-data" },
      });
      return res.data;
    } catch (error) {
      throw new Error(extractErrorMessage(error, "Unable to save profile."));
    }
  }

  async updateProfile(id: number, payload: MentorProfilePayload) {
    try {
      // An empty multipart list has no keys and would leave existing modes unchanged.
      // Use a JSON array to explicitly clear it, as specified by the API.
      const clearModes = payload.teaching_modes?.length === 0;
      const hasFiles = !!(payload.profile_pic || payload.banner || payload.identity_verification);
      if (clearModes && !hasFiles) {
        const res = await api.patch(`${API.MENTOR_PROFILE}/${id}`, payload);
        return res.data;
      }
      const res = await api.patch(`${API.MENTOR_PROFILE}/${id}`, this.buildProfileFormData(payload), {
        headers: { "Content-Type": "multipart/form-data" },
      });
      if (clearModes) {
        await api.patch(`${API.MENTOR_PROFILE}/${id}`, { teaching_modes: [] });
      }
      return res.data;
    } catch (error) {
      throw new Error(extractErrorMessage(error, "Unable to update profile."));
    }
  }

  async toggleLike(mentorId: number, isLiked: boolean) {
    try {
      const res = isLiked
        ? await api.delete(API.MENTOR_LIKE, { data: { mentor: mentorId } })
        : await api.post(API.MENTOR_LIKE, { mentor: mentorId });
      return res.data;
    } catch (error) {
      throw new Error(extractErrorMessage(error, "Unable to update like."));
    }
  }

  async rateMentor(mentorId: number, rating: number) {
    try {
      const res = await api.post(API.MENTOR_RATING, { mentor: mentorId, rating });
      return res.data;
    } catch (error) {
      throw new Error(extractErrorMessage(error, "Unable to submit rating."));
    }
  }
}

export default new MentorService();
