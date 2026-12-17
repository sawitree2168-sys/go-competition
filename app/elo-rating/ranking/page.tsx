import type {Metadata} from "next";
import PublicPage from "@/components/PublicPage";
import EloRanking from "./EloRanking";
export const metadata:Metadata={title:"อันดับคะแนน ELO Rating · GO TOURNAMENT"};
export default function Page(){return <PublicPage icon="stats" title="อันดับคะแนน ELO" current="/elo-rating"><EloRanking/></PublicPage>;}
