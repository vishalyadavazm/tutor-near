import axios from "axios";
import { API } from "@/constants/api";

export interface PublicMentorEntry {
  id: number;
  first_name: string | null;
  last_name: string | null;
  total_rating: number;
  rating_count: number;
  total_likes: number;
  profile: {
    profile_pic: string | null;
    banner: string | null;
    expertise: string;
    about: string;
    city: string;
    state: string;
    total_expierence_in_years: number | null;
    is_available: boolean;
    courses_can_teach: { id: number; name: string }[];
    highest_qualification: { id: number; name: string }[];
    teaching_modes: { id: number; name: string }[];
  };
}

// Public requests must not inherit the authenticated client's tokens,
// cookies, or session-expiry redirects.
const publicApi = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL,
  timeout: 30000,
  withCredentials: false,
});

export async function getTopMentorsPage(signal?: AbortSignal, perPage = 9): Promise<{
  mentors: PublicMentorEntry[];
  totalRecords: number | null;
}> {
  const response = await publicApi.get<{ data: PublicMentorEntry[]; info?: { total_records?: number } }>(API.OPEN_MENTORS, {
    params: { page: 1, per_page: perPage, sort: "-top,-total_likes,id" },
    signal,
  });
  return { mentors: response.data.data, totalRecords: response.data.info?.total_records ?? null };
}

export async function getTopMentors(signal?: AbortSignal): Promise<PublicMentorEntry[]> {
  return (await getTopMentorsPage(signal)).mentors;
}
