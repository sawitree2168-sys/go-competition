import { redirect } from "next/navigation";

/** The kyu ranking lives beside the dan ranking now; old links keep working. */
export default function Page() { redirect("/dan?tab=rank&board=kyu"); }
