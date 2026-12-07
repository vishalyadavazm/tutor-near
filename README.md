# TutorNear

TutorNear is a tutoring marketplace frontend built with Next.js, React, and TypeScript. It helps students discover tutors, allows tutors to manage their profiles, and provides an administration area for staff.

## Features

- Public tutor directory with search, location, course, experience, rating, and verification filters
- Student and teacher registration with OTP verification
- Password and OTP login
- Role-based routing for students, teachers, admin users, and staff
- Student job posts and teacher opportunity browsing
- Tutor profiles with qualifications, courses, experience, ratings, likes, and comments
- Profile completion indicators
- Enquiry management
- Admin and staff account management
- Course and qualification reference lists
- Test categories, draft and published tests, and question editing with image options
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
| `/admin/test-series` | Admin/staff with module access | Manage tests and questions |
| `/admin/test-series/[id]` | Admin/staff with module read access | Preview, edit and publish a test |
| `/test-series` | Authenticated with module access | Browse tests or create drafts |
| `/test-series/[id]` | Authenticated with module read access | View questions and manage your own test |
| `/test-series/categories` | Authenticated with category access | View or manage test categories |

## Test Series Setup

The module follows the [UAT API documentation](https://uat-backend.thepolyvalent.in/apidoc#test-series). To use that backend, set these values in `.env.local` and restart the development server (or rebuild for production):

```env
BACKEND_URL=https://uat-backend.thepolyvalent.in
NEXT_PUBLIC_API_URL=/api/proxy
```

Sign in with an account for the selected backend. In **Admin dashboard → Permissions**, grant the required access for each profile type. Teachers need `test_category` read access to select categories, plus `test_series` create/read/update/delete access to manage their own tests. Students can be given `test_series` read access to browse published tests; category read access enables the category filter. Admin always has full access.

Create an active category, create a draft test, add questions, preview it, then publish. Lists use backend search and pagination with 10 records per page. Questions support one or multiple correct answers, marks, negative marks, explanations, and JPG/PNG images up to 2 MB on questions and options. Editing options preserves saved option IDs and images; omitted saved options are deleted by the API.

Navigation and actions follow `/permission/me`, with ETag revalidation on focus and every 30 seconds while the page is visible. Backend permission updates can take about 5 seconds to propagate. The backend enforces permissions and ownership; non-admin users can modify only their own tests. Answer keys are shown only to Admin and the creator, and hidden in preview mode.

The documented API does not yet provide test attempts, answer submission, scoring, or results. This module supports authoring, publication, browsing, and question previews.

## Authentication and Authorization

Authentication state is stored in `localStorage`:

- `authToken` contains the API bearer token.
- `authSession` records an authenticated session.
- `authSessionId` changes on each successful login so permissions are revalidated for the new session.
- `userRole` contains `student`, `teacher`, `admin`, or `staff`.
- `accountProfile` contains non-sensitive account display details.

The `RequireAuth` component protects role-specific routes. Users without a session are redirected to the appropriate sign-in page, and users with an incorrect role receive a permission message.

On HTTP 401 responses, the Axios interceptor clears the local session and redirects to `/login` or `/admin` depending on the current area.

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

## Development Notes

- Dashboard and profile layouts require authentication.
- Public `/student` and `/teachers` behavior can differ based on role and account state.
- API and form validation errors are shown as field errors or toast notifications where appropriate.
- The admin dashboard contains placeholders for future job-post and teacher verification workflows.
