import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TITLE, TITLES } from '../js/data.js?v=1.3.0';
import { SCANNERS, makeLinkCode, readLinkCode } from '../js/links.js?v=1.3.0';
import { fullMarks, ownsFullStaff, parseStaffRow, refreshLevels } from '../js/achievements.js';
import { publishedLevels } from '../js/kasane-levels.js';
import { playerFighter } from '../js/battle.js?v=1.3.0';
import { journal } from '../js/journal.js';

const storage = new Map();
Object.defineProperty(globalThis, 'localStorage', {value:{
  getItem:k=> storage.get(k) ?? null, get length(){return storage.size}, key:i=>[...storage.keys()][i]
}});
const put = (k,v) => storage.set(k,JSON.stringify(v));
const scan = best => {
  put('kt.best',best);
  return SCANNERS.kasane().t.filter(id => TITLE[id].stars);
};
const ids = ['kt10','kt11','kt12','kt13','kt14'];

test('★8〜★12の全良と全特良は下位も解禁。FC、スコアだけ、他譜面の★は不可',()=>{
  for(const [i,id] of ids.entries()){
    const level=i+8;
    assert.equal(TITLE[id].stars,level);
    for(const crown of ['zenryo','zentoku']) {
      assert.deepEqual(scan({a:{level,crown}}),ids.slice(0,i+1));
      assert.deepEqual(scan({a:{level:level-.1,crown}}),ids.slice(0,i));
    }
  }
  assert.deepEqual(scan({a:{level:12.1,crown:'fc'},b:{level:7.9,crown:'zenryo'},c:{score:1000000,level:12}}),[]);
  assert.deepEqual(scan({a:{level:10,course:'kasane',crown:'zentoku'}}),[]);
  assert.equal(fullMarks({'不明★12':{crown:'zenryo'}}).unknown,1);
  assert.deepEqual(scan({}),[]);
});
test('重ね太鼓の実際のUID全件で、成績に難易度がなくても公開譜面DBと照合',()=>{
  assert.ok(publishedLevels.length > 200);
  for(const [uid,level] of publishedLevels) {
    assert.deepEqual(scan({[uid]:{score:888000,crown:'zenryo'}}),ids.filter(id=>TITLE[id].stars<=level));
  }
});
test('確率、装備スキル、専用制限、ステッキの完全体所持列',()=>{
  assert.equal(new Set(TITLES.map(t=>t.id)).size,TITLES.length);
  const picks=[...ids,'pp4'];
  assert.deepEqual(picks.map(id=>TITLE[id].n),[1e6,2e6,5e6,1e7,3e7,1e7]);
  for (const id of picks) {
    const f=playerFighter('guest',[id]);
    assert.ok(f.atk>0 && f.skills[0].cd > 0 && TITLE[id].passive);
  }
  const name='夢追う群星のステッキ';
  assert.deepEqual(TITLE.pp4.only,['Lencie']);
  assert.equal(ownsFullStaff([{name,own:true,fown:false}]),false);
  assert.equal(ownsFullStaff([{name,own:true,fown:true}]),true);
  assert.throws(()=>parseStaffRow(name+'\tYES\tNO'));
  assert.throws(()=>parseStaffRow(name+'\tYES'));
  assert.throws(()=>parseStaffRow('別のステッキ\tYES\tYES'));
  const rewards=parseStaffRow(name+'\tYES\tYES');
  assert.deepEqual(rewards,['pp1','pp4']);
  assert.deepEqual(readLinkCode(makeLinkCode('petit',rewards)).t,rewards);
  assert.deepEqual(readLinkCode(makeLinkCode('petit',['pp1','pp3','pp2'])).t,['pp1','pp3','pp2']);
  const render=user=>journal({user,L:new Set(),inventory:{},scans:{},gameId:'petit'});
  assert.match(render('Lencie'),/data-staff/);
  for(const user of ['guest','Goyo_Ota','tamakomugi']) assert.doesNotMatch(render(user),/data-staff|data-code-go|data-preview/);
});
test('追加4種の境界値',()=>{
  for(const [game,key,prop,id,limit] of [
    ['pokapoka','pokapoka-railway-save-v1','totalPassengers','pk8',1e6],
    ['rpg','zenkai-rpg-save-v1','bossKills','rp9',50],
    ['dungeon','ocdungeon_save_v1','clears','dg8',100]
  ]){
    for (const v of [limit-1,limit]) {
      put(key,{stats:{[prop]:v}});
      assert.equal(SCANNERS[game]().t.includes(id),v===limit);
    }
  }
  for(let i=1;i<=5;i++){
    put('sf:best:a:'+i,{ap:i%2,app:!(i%2)});
    assert.equal(SCANNERS.feather().t.includes('sf7'),i===5);
  }
});
test('新譜の反映と通信失敗時の継続利用',async t=>{
  const mock=t.mock.method(globalThis,'fetch',async()=>({ok:true,json:async()=>({songs:[{charts:[
    {uid:'new',level:11.8,course:'sealed'},{uid:'roman',level:10,course:'kasane'}
  ]}]})}));
  assert.ok(await refreshLevels(true));
  assert.deepEqual(scan({new:{crown:'zenryo'}}),ids.slice(0,4));
  assert.deepEqual(scan({roman:{crown:'zentoku'}}),[]);
  mock.mock.mockImplementation(async()=>{throw Error('offline')});
  assert.equal(await refreshLevels(true),false);
  assert.deepEqual(scan({new:{crown:'zentoku'}}),ids.slice(0,4));
});
