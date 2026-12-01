import type { Metadata } from "next";
import HomePage from "@/components/home/HomePage";

export const metadata: Metadata = {
  title: "TutorNear | Find a Verified Teacher for Your Next Step",
  description: "Discover verified teachers on TutorNear. Compare subjects, experience, qualifications and ratings, then sign in to connect with a tutor.",
};

export default function Page() {
  return <HomePage />;
}
