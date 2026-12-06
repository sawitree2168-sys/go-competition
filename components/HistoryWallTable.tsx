"use client";
import {ResultsContent} from './ResultsPattern';
import {historyPattern} from '@/lib/results-pattern';
import type {HistoryWall,WallRow} from '@/lib/history-walllist';
export type WallView='overview'|'cards';
export default function HistoryWallTable({wall,rows,view}:{wall:HistoryWall;rows:WallRow[];view:WallView}){
 const {story,roundLabels}=historyPattern(wall,rows);
 return <ResultsContent story={story} roundLabels={roundLabels} view={view==='overview'?'wall':'cards'} showControls={false} showHeading={false}/>;
}
