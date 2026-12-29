# TutorNear

TutorNear is a tutoring marketplace frontend built with Next.js, React, and TypeScript. It helps students discover tutors, allows tutors to manage their profiles, and provides an administration area for staff.

## Features

- Public tutor directory with search, location, course, experience, rating, and verification filters
- Homepage Test Series section with navigation, practice features and sign-in continuation to the test catalog
- Student and teacher registration with OTP verification
- Password and OTP login
- Shared signed-in account controls across application headers, including job posts and post details; name and photo load once per session and refresh after profile saves
- Role-based routing for students, teachers, admin users, and staff
- Student job posts and teacher opportunity browsing
- Tutor profiles with qualifications, courses, experience, ratings, likes, and comments
- Profile completion indicators
- Enquiry management
- Admin and staff account management
- Course and qualification reference lists
- Test categories, draft and published tests, and question editing with image options
- Practice re-attempts, first-attempt leaderboards, test feedback, permanent ratings, likes and saved tests
- Admin permissions for Test Series access by profile type

## Tech Stack

- Next.js 16 App Router
- React 19
- TypeScript
- Tailwind CSS 4
- Axios
- React Hook Form and Zod
- Zustand
- React Hot Toast

## Getting Started

### Prerequisites

- Node.js 20 or later
- npm
- A running TutorNear REST API

### Installation

```bash
npm install
```

### Environment Variables

Create a `.env.local` file in the project root:

```env
NEXT_PUBLIC_API_URL=https://your-api.example.com/v1/api
BACKEND_URL=https://your-api.example.com
```

- `NEXT_PUBLIC_API_URL` is used directly by the Axios client for API requests.
- `BACKEND_URL` enables Next.js media and proxy rewrites in `next.config.ts`.

The API client also uses paths such as `/auth/passwordlogin/`, `/mentor/all`, and `/post/posts`.

### Development

```bash
npm run dev
```

Open `http://localhost:3000`.

### Production

```bash
npm run build
npm run start
```

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the Next.js development server |
| `npm run build` | Create a production build |
| `npm run start` | Start the production server |
| `npm run lint` | Run ESLint |

## Routes

| Route | Access | Purpose |
| --- | --- | --- |
| `/` | Public | Homepage, tutor highlights, and job post highlights |
| `/login` | Public | User login |
| `/register` | Public | Student or teacher registration |
| `/forgot-password` | Public | Password reset |
| `/student` | Authenticated | Search and filter tutors |
| `/student/posts` | Authenticated | Browse and create job posts |
| `/teacher/[id]` | Public | Public tutor profile |
| `/teachers` | Public | Teacher directory view |
| `/dashboard` | Authenticated teacher | Teacher dashboard and profile completion |
| `/profile` | Authenticated | Role-aware student or teacher profile editor |
| `/admin` | Public | Admin and staff sign-in |
| `/admin/dashboard` | Admin/staff | Administration dashboard |
| `/admin/enquiries` | Admin/staff | View enquiries |
| `/admin/courses` | Admin/staff | View course options |
| `/admin/qualifications` | Admin/staff | View qualification options |
| `/admin/staff` | Admin | Create and view staff accounts |
| `/admin/profile` | Admin/staff | Administration profile |
| `/admin/permissions` | Admin | Set module permissions for teachers, staff, students and parents |
| `/admin/test-categories` | Admin/staff with module access | Manage test categories |
| `/admin/test-sub-categories` | Admin/staff with subcategory access | Manage owned subcategories; Admin manages any |
| `/admin/test-series` | Admin/staff with module access | Manage tests and questions |
| `/admin/test-series/[id]` | Admin/staff with module read access | Preview, edit and publish a test |
| `/test-series` | Authenticated with module access | Browse tests or create drafts |
| `/test-series/[id]` | Authenticated with module read access | View questions and manage your own test |
| `/test-series/mine` | Teacher with test series read access | Search and manage only the teacher's own tests |
| `/test-series/attempts` | Teacher with attempt read access | View the teacher's own attempts and results |
| `/test-series/attempts/[id]` | Teacher with attempt read access | Take or resume a test, or review the result |
| `/test-series/categories` | Authenticated with category access | View or manage test categories |
| `/test-series/sub-categories` | Authenticated with subcategory access | Search, create and manage own subcategories |
| `/test-series/saved` | Any authenticated user | View and remove own bookmarks; no module permissions needed |
| `/test-series/feedback` | Any authenticated user | Track own reports and respond to reports on owned tests |
| `/admin/test-feedback` | Admin | Review, reply, resolve/reject or delete test feedback |
| `/student/test-series` | Student/parent with test series read access | Browse published tests, including inactive tests |
| `/student/test-series/attempts` | Student/parent with attempt read access | View own attempts and results |
| `/student/test-series/attempts/[id]` | Student/parent with attempt read access | Resume a test or review the result |

## Test Series Setup

The module follows the [UAT API documentation](https://uat-backend.thepolyvalent.in/apidoc#test-series). To use that backend, set these values in `.env.local` and restart the development server (or rebuild for production):

```env
BACKEND_URL=https://uat-backend.thepolyvalent.in
NEXT_PUBLIC_API_URL=/api/proxy
```

Sign in with an account for the selected backend. In **Admin dashboard → Permissions**, grant the required access for each profile type. Teachers need `test_category.read`, `test_sub_category.read` and `test_series.create` to select an active owned subcategory and create a draft. Subcategory create/update/delete actions use the new `test_sub_category` permission and require ownership, except for Admin. The backend now grants test-series read and attempt create/read/update by default for all profile types, plus subcategory read; teachers also receive subcategory create/update/delete and category read by default. Admin can revoke these grants, and the UI follows `/permission/me` rather than hardcoding them. Admin always has full access.

Create an active category, create a subcategory (for example SSC ? SSC Pre 2027), create a draft test in that subcategory, add questions, preview it, then publish. Test create requests send `sub_category`, never the read-only `category`. Teachers can select only their own active subcategories under active categories; Admin can select any. Subcategories can also be created inside the draft popup without losing entered test details. The backend migrated existing tests into General subcategories; existing metadata can still be edited without resending an unchanged inactive parent. Only Admin can change subcategory activity. Delete actions explain that categories with subcategories, or subcategories with tests, must be emptied first. Lists use backend search and pagination with 10 records per page. Questions support one or multiple correct answers, marks, negative marks, explanations, and JPG/PNG images up to 2 MB on questions and options. Editing options preserves saved option IDs and images; omitted saved options are deleted by the API.

Teachers with `test_series.create` see **Create test series** on their dashboard and profile. It opens the draft form in a popup so their unsaved profile edits remain in place. Category/subcategory selection requires `test_category.read` and `test_sub_category.read`; opening saved drafts requires `test_series.read`. **My test series** is available in the teacher dashboard, profile navigation and test navigation when read access is enabled. It opens `/test-series/mine`, which sends `created_by:eq:<user ID from /permission/me>` alongside search, category, subcategory, activity and publication filters. A missing account ID prevents this list from loading without an owner filter. Read-only teachers can open their own list; creation remains a separate permission. Teacher ownership uses the user ID from `/permission/me` when available, with email matching for older responses.

Test catalogs support backend category ? subcategory filtering, saved/liked/attempted-by-me filters, and sorting by newest, average rating, likes or name. Changes reset pagination to page one and preserve creator restrictions in teacher profiles and My test series. Category and subcategory dropdowns show complete option lists without pagination or Load more controls. Catalogs wait until a filter is opened or a category is selected before requesting subcategories, and keep category choices available independently. All test dropdown callers use `/api/test-series/options`, one authenticated browser request per lookup. This application route forwards the caller's cookie or bearer credentials to the configured `BACKEND_URL`; the backend still enforces module access and ownership. It aggregates the backend's bounded pages on the server, using at most three concurrent requests, with total/progress/page checks, cancellation, a 45-second timeout and a 100-page ceiling. Responses are private and not HTTP-cached. Concurrent browser consumers share the same lookup, including replacement development mounts, and reuse completed data for 60 seconds within the same login. Errors are not cached; session changes and successful category/subcategory writes clear the cache. Test creation requests active subcategories only for the selected category, with teacher ownership restrictions preserved. Students without category read access can still derive category references after opening a filter. Deploy with `BACKEND_URL` configured and `NEXT_PUBLIC_API_URL=/api/proxy` so HttpOnly authentication cookies are available to this application route. Subcategory management uses backend name/category/owner/activity filters and 10 rows per page with `total_records`. Cards, details and saved tests display both category and subcategory.

The teacher dashboard uses a compact profile summary, current verification and availability, one detailed completion section, and actual courses, teaching modes and experience. Profile data uses `/mentor/profile`, including the basic user response before a profile exists. The completion action changes to Update profile at 100%; completed checklist entries are not struck through. Dashboard and profile navigation use the same My test series destination.

Teachers with test series read access also have **Browse all tests** in their dashboard navigation and the test-series panel on their dashboard and profile. It opens `/test-series`, which includes other creators' published, active tests as permitted by the backend. The owner filter applies only to My test series. Editing, deletion and answer keys stay restricted to the creator or Admin.

Teachers can attempt published, active tests from other teachers or Admin using the Attempt test action in Browse all tests or the test detail. Enable `test_attempt.create`, `read` and `update` for Teacher in Admin Permissions; test series create/update access does not grant attempt access. Their My attempts links use `/test-series/attempts`, with the same server timer, saved answers, scoring, result review and completion animation as students. Only the signed-in teacher's attempts can be played or reviewed here. Tests the teacher created remain in the authoring and preview workflow.

Navigation and actions follow `/permission/me`, loaded when the authenticated app starts or the login/session changes. There is no automatic timer, focus or permission-event refresh; reload the page or explicitly retry to fetch changed permissions. The backend enforces permissions and ownership; non-admin users can modify only their own tests. Answer keys are shown only to Admin and the creator, and hidden in preview mode.

Students and parents see a Test Series section on their profile and an entry on their tutor-browsing page. Their catalog filters on `is_published:eq:true` and does not expose teacher management controls. Inactive published tests remain visible with an Inactive label and a disabled attempt button. Opening an unfinished attempt checks the current series status before displaying the exam; completed results remain accessible. Enable `test_series.read` and `test_attempt.create`, `read`, and `update` for the student workflow. The current API grants these by default; Admin can revoke them.

The [Test Attempts API](https://uat-backend.thepolyvalent.in/apidoc#test-attempts) supports unlimited practice re-attempts. Starting resumes an existing unfinished attempt or creates a new attempt with a new timer and no carried-over answers. The start confirmation uses `is_attempted` to explain that re-attempts do not affect rank. My Attempts displays `attempt_number`, and re-attempt workspaces/results are labelled as unranked practice. Legacy 409 responses containing an existing attempt ID still offer View result; newer concurrent-start conflicts show the backend's retry message. Answers save per question, empty selections clear an answer, and failed saves stay visible with retry/discard controls. The timer uses server `remaining_seconds`, corrects after saves, and submits on expiry after the active answer request completes. All marks, counts, ranks and explanations come from the server. In-progress attempts never show correct answers or explanations. My Attempts requests only the current user's records using the user ID from `/permission/me`.

The attempt screen uses a compact computer-based exam layout: question and options, a countdown, section navigation, a five-state question palette, Clear Response, Mark for Review & Next, and Save & Next. Choosing an option still saves immediately; Save & Next confirms the response, clears its review flag, and advances. Review flags, visited questions, and the current position persist on the same device per account and attempt; they are not sent as answers or synced between devices. Section tabs come from `[Section name]` headings in question text, with a single Questions tab for papers without headings. Instructions, a question-only paper preview, text sizing, and a section-wise submission summary are available. The layout adapts to mobile with a question-palette popup. The timer and scoring continue to follow the backend; no section timers are inferred.

Student and teacher attempts require browser full screen before starting or resuming. Full-screen denial or an unsupported browser prevents the start request; direct attempt links hide questions until full screen is enabled. Exiting full screen, switching tabs, or losing window focus locks questions and answer actions until the user explicitly returns to full screen. Saved answers and pending choices are preserved, and the server-based timer continues; only normal timer expiry triggers automatic submission. Full screen is released on completion or leaving the attempt. Focus interruption counts are local to the account and attempt on that device, not a server audit or grading penalty. Browsers retain Escape and operating-system controls: this guard cannot prevent opening other tabs or applications or provide secure exam proctoring.

Each test card, test detail and finished result has a **Leaderboard** action when `test_attempt.read` is enabled. The popup requests `/test-series/attempts` for that test only, sorted by descending score, with backend pagination of 10 entries and status filters. It preserves backend ranks, including ties, and displays negative scores. In-progress attempts have no rank. Candidate emails are omitted from the table. Students can follow a result/resume link only for their own attempt when `can_open` is explicitly true; other candidates' answers are never requested by the leaderboard.

The finished result has a score and rank panel, accuracy calculated from correct and wrong answer counts, and an answer review with a question overview and explanations. A successful submission plays a short confetti and medal animation once; opening an existing result does not replay it. Result animations respect reduced-motion preferences and do not block navigation. Leaderboard requests always include `attempt_number:eq:1`; practice attempts never receive a displayed rank.

Test cards and details display ratings, likes and save controls from the series metadata. Likes and bookmarks update only the selected test after successful requests. Completing a test enables a permanent 1–5 star rating with an optional review, plus likes; creators cannot rate or like their own tests. Rating/review lists use `/test-series/rating` with backend pagination. There is no GET likes request and no edit/delete rating action.

Test creator details use `created_by.first_name`, `last_name`, and `profile_type` on cards, test details, saved tests and finished results. Creator emails are never displayed. Only creators whose profile type is Teacher receive a **View profile** link, using their user ID at `/teacher/<id>?tab=tests` to open the Test series tab directly; other profile types remain plain text. If names are missing, the role or a generic Creator label is shown. Ownership checks continue to prefer the user ID, with the new email field (or the legacy name field) used only for older permission responses without an account ID.

Teacher public profiles have Overview and Test series tabs with keyboard navigation. Overview contains the profile details, ratings and reviews together. The Test series tab is available with `test_series.read` and loads the teacher's published tests only when first opened. It stays mounted while switching tabs to preserve search, pagination and engagement state; opening a different teacher starts a fresh profile. The section requests `is_published:eq:true,created_by:eq:<teacher user ID>`, with backend name search and pagination of 10 tests per page using `total_records`. It reuses catalog attempt/re-attempt, engagement and leaderboard controls. Inactive published tests remain visible with attempts disabled; drafts and tests from other creators are excluded. Test-list errors and retry do not block the teacher profile. Ratings and community comments appear below the profile details in Overview, while the contact card remains available independently of the selected tab.

Saved tests use `/test-series/saved`, including `test_series_detail`, independently of module CRUD permissions. Removing a bookmark uses the saved-record ID; card-level toggles use the test ID. The backend hides tests that later become inactive/unpublished except from the creator. Student/teacher activity links stay available without test-series CRUD grants.

Feedback can be submitted from an in-progress question or finished result, with the actual question and attempt IDs. Reports use `/test-series/feedback`: reporters edit the type/message/question or delete only while open; creators and Admin reply and change status to open/resolved/rejected; Admin can delete closed reports. Feedback lists rely on the API's own-reports/owned-tests visibility rules, support status filters and backend pagination, and never expose reporter email. These community features use the signed-in session and do not introduce new permission modules.

### Study notes

Authenticated users can open **Study notes** at `/notes` from the student navigation, teacher dashboard, profile header or Admin dashboard. The catalog has backend title/category/subcategory filters and numbered pagination of 10 entries using `info.total_records`. Teachers have **My notes** at `/notes/mine`. Teacher public profiles also have a lazy-loaded **Notes** tab; creator links from notes open `/teacher/<user-id>?tab=notes` and display names rather than email addresses.

The [Notes API](https://uat-backend.thepolyvalent.in/apidoc#notes) uses a separate hierarchy from tests: Admin creates categories at `/notes/categories`; Admin and Teachers create subcategories at `/notes/sub-categories`. A teacher may upload into any active subcategory, including another creator's, but may edit/delete only their own notes and subcategories. Categories and `is_active` controls are Admin-only. The `note_category` and `notes` module permissions are checked alongside these role and ownership restrictions. Student, Parent and Staff uploads remain unavailable even if their matrix grants create access.

Upload accepts a title, description and one file, with optional publishing and learner downloads. New notes default to draft and view-only. Edit supports metadata changes and file replacement; deletion is confirmed, and non-empty group errors remain visible. Upload format and size limits come from `/notes/settings`; Admin can update them at `/notes/settings`. Multipart requests preserve explicit false flags and let Axios set the file boundary. Invalid formats, oversized/empty files and server content-validation errors are handled without dismissing the form.

`/notes/<id>` reads files through the authenticated `/notes/notes/<id>/view` endpoint. PDFs use a locally bundled PDF.js viewer with page navigation and zoom, without print/download controls. Images and plain text have inline previews; other allowed formats require downloading to a compatible application, or a PDF version when view-only. Download appears only when `can_download` is true and rechecks current metadata before calling the authenticated download endpoint. Raw metadata URLs are never opened or sent to an external viewer. View-only removes the app's download action; it cannot prevent copying a file already received by the browser.

### SSC PRE practice papers

`data/test-series/` contains four original English-language SSC CGL Tier-I practice papers, with 120 distinct questions in total. Each paper has 30 questions across four subjects, 60 marks, an 18-minute overall timer, and a 0.5-mark deduction per wrong answer. These are short practice papers, rather than official previous-year papers or reproductions of the full examination. The original paper is `ssc-pre-cgl-tier-1.json`; papers 2–4 are `ssc-pre-cgl-tier-1-set-2.json`, `ssc-pre-cgl-tier-1-set-3.json`, and `ssc-pre-cgl-tier-1-set-4.json`. Every question has an answer and explanation; factual reference sources are recorded in each file.

```bash
node scripts/create-ssc-pre-test.mjs --list
node scripts/create-ssc-pre-test.mjs --all --dry-run
node scripts/create-ssc-pre-test.mjs --set 2
node scripts/create-ssc-pre-test.mjs --all
```

The upload command asks for a UAT Admin email and a hidden password locally, once for the selected papers. It keeps login cookies in memory and never stores credentials in the repository. It creates or reuses the matching SSC category, an active owned SSC CGL Tier-I Practice subcategory, and owned drafts using the new `sub_category` payload, uploads and verifies each paper's 30 questions, and prints the draft IDs. Already imported matching questions are skipped, so `--all` can be rerun after an interruption. Nothing is published automatically. Open each draft in Admin to review and publish it. To resume a particular draft, use `node scripts/create-ssc-pre-test.mjs --set 2 --resume-id YOUR_DRAFT_ID`; existing edits are never overwritten. Running without `--set` or `--all` keeps the original behaviour of uploading paper 1. The papers and answer keys are kept outside the public frontend bundle.

## Authentication and Authorization

Authentication state is stored in `localStorage`:

- `authToken` contains the API bearer token.
- `authSession` records an authenticated session.
- `authSessionId` changes on each successful login so permissions are revalidated for the new session.
- `userRole` contains `student`, `teacher`, `admin`, or `staff`.
- `accountProfile` contains non-sensitive account display details.

The `RequireAuth` component protects role-specific routes. Users without a session are redirected to the appropriate sign-in page, and users with an incorrect role receive a permission message.

For a protected request returning HTTP 401, the Axios interceptor tries the cookie-based `/auth/refreshtoken` once and retries the original request. Concurrent failures share a refresh, and late responses from the old access cookie reuse that refresh. The separate refresh client prevents recursive retries. A 401 from refresh or a second 401 on the original request clears the local session and redirects to `/login` or `/admin`; temporary network/server failures remain retryable without clearing identity. Login/OTP requests do not trigger refresh, and failed responses from an older login cannot clear a newer account.

Confirmed logout calls `/auth/logout` with credentials, after any active refresh has settled, then clears the local session and redirects. Repeated clicks share the same logout request. A temporary failure stays in the confirmation dialog with a retryable error; the app does not claim a successful server logout. An already expired session can still be cleared locally.

`/permission/me` is checked on the authenticated page load and when the login/session changes. There is no interval, window-focus or permission-event polling. Profile display changes and normal token rotation do not restart the permission request. A failed check remains denied until the user explicitly retries or reloads the page. Backend permission changes appear after a reload or explicit refresh.

Successful password and OTP logins replace the previous account details, role and bearer token together. Cookie-based responses without a token remove any old bearer token. Test Series access requires the role stored for navigation to match the identity returned by `/permission/me`; a mismatch displays a sign-in recovery message instead of module actions.

## Project Structure

```text
src/
  app/                 App Router pages and layouts
  components/
    admin/             Administration UI
    auth/              Authentication and route protection
    common/            Shared small components
    shared/            Shared application components
    student/           Student and job-post features
    teacher/           Teacher dashboard and profiles
    ui/                Reusable UI controls
  constants/           Centralized API endpoint constants
  lib/                 Axios, validation, filtering, and notification utilities
  services/            REST API service modules
  utils/               Authentication, account, and display helpers
```

## API Integration

- `src/constants/api.ts` defines endpoint paths.
- `src/lib/axios.ts` configures authentication, timeouts, and global error handling.
- `src/services/` contains auth, mentor, student, staff, and enquiry operations.
- Media returned by the backend is used for profile and job-post images.

The mentor directory sends paginated API filters using the API's filter syntax. The client debounces text changes and cancels superseded requests.

List screens use `info.total_records` from the filtered API response for total counts, `Page X of Y`, and `Showing X–Y of Z` summaries. This covers tutors, teacher verification, staff, reference lists, enquiries, statuses, history, comments, test series, questions, attempts and leaderboards. Each screen retains its existing page size; accumulated post lists show the loaded range against the backend total. A missing total falls back to `more_records` without inventing a count, and zero remains a valid total.

Pagination includes clickable page numbers, an orange current-page indicator, ellipses for long lists, and a **Go to page** field for direct jumps. Jumps are bounded by the backend total and disabled while loading or editing. Each jump requests only the selected page. When a total is unavailable, Previous/Next navigation remains available without inventing page numbers.

## Development Notes

- Dashboard and profile layouts require authentication.
- Public `/student` and `/teachers` behavior can differ based on role and account state.
- API and form validation errors are shown as field errors or toast notifications where appropriate.
- The admin dashboard contains placeholders for future job-post and teacher verification workflows.
