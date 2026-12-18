import test from 'node:test';
import assert from 'node:assert/strict';
import { scoreBeforeRound, wallCell } from './competition-report.mjs';
const game = (round, code, winner, pool = '') => ({ round_number: round, state: 'verified', black_athlete_id: 'a', white_athlete_id: 'b', winner_athlete_id: winner, result_code: code, pool_label: pool });
test('pre-round scores include earlier verified wins, draws and byes only in the same pool', () => {
 const matches = [game(1,'black_win','a'),game(2,'draw',null),game(4,'black_win','a'),game(1,'black_win','a','B'),{...game(2,'black_win','a'),state:'pending'}];
 assert.equal(scoreBeforeRound(matches,[{athlete_id:'a',round_number:3}], 'a',4),2.5);
 assert.equal(scoreBeforeRound(matches,[], 'a',1),0);
});
test('wall list resolves opponents in their pool and does not publish pending results', () => {
 const standings = [{athlete_id:'b',pos:9,pool_label:'B'},{athlete_id:'b',pos:2,display_name:'Opponent'}];
 assert.equal(wallCell([game(1,'black_win','a')],[],standings,'a',1).text,'2+');
 assert.equal(wallCell([game(1,'double_loss',null)],[],standings,'a',1).tone,'loss');
 assert.equal(wallCell([{...game(1,'black_win','a'),state:'pending'}],[],standings,'a',1).tone,'pending');
 assert.equal(wallCell([game(1,'draw',null)],[],standings,'a',1).tone,'draw');
 assert.equal(wallCell([{...game(1,'black_win','a'),state:'void'}],[],standings,'a',1).text,'–');
 assert.equal(wallCell([],[{athlete_id:'a',round_number:2}],standings,'a',2).text,'BYE +');
});
test('a wall cell names the opponent so the round popup can say who they met', () => {
 const standings = [{athlete_id:'b',pos:2,display_name:'Opponent'}];
 const cell = wallCell([game(1,'black_win','a')],[],standings,'a',1);
 assert.equal(cell.opponent,'Opponent'); assert.equal(cell.opponent_athlete_id,'b');
 assert.equal(wallCell([],[{athlete_id:'a',round_number:2}],standings,'a',2).opponent,null);
});
