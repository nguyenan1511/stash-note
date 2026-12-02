import { redirect } from "next/navigation";
import { getUser } from "@/lib/server/auth";

export default async function Home() {
  redirect((await getUser()) ? "/projects" : "/login");
}
