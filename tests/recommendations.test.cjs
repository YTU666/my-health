const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const start=html.indexOf('// Recommendation rules:');
const end=html.indexOf('// Recommendation rendering.',start);
assert(start>0&&end>start,'Recommendation rules included in app');
const ctx=vm.createContext({});
const core=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].find(x=>x[1].includes('// Profile rules.'))[1];
vm.runInContext(core,ctx);
const build=vm.runInContext(html.slice(start,end)+'\nbuildDayRecommendations',ctx);
const date='2026-11-28';
const make=(day={},history={})=>({goal:2650,custom:[],profile:{version:1,completed:true,goal:'gain',startWeight:70,targetWeight:75,nutritionMode:'manual',calorieGoal:2650,proteinGoal:null,restrictions:true,tracking:{food:true,weight:true,training:true,steps:true,sleep:true,measurements:false,knee:true}},days:{[date]:{foods:[],...day},...history}});
const find=(cards,id)=>cards.find(x=>x.id===id);
const complete={foods:[['Тест',100,10,2,12,100,'Обед']],weight:72,pain:0,swelling:false,unstable:false,sleep:8,steps:5000};
let cards=build(make(),date);
assert.equal(cards.length,1);
assert(find(cards,'missing'));
assert(!cards.some(x=>x.tone==='urgent'));
assert(!cards.some(x=>/дефицит|добрать|недоедаешь/.test(x.text)));
console.log('PASS empty diary: missing data, no invented health or nutritional conclusions');

cards=build(make({...complete,pain:2,swelling:true,unstable:true,done:true,sleep:5}),date);
assert.equal(cards[0].id,'knee');assert.equal(cards[0].tone,'urgent');
assert(find(cards,'sleep').reason.includes('5'));
assert(find(cards,'recovery'));
assert(!cards.some(x=>/увеличь|добери шаги|10000/.test(x.text)));
cards=build(make({...complete,pain:1,swelling:true}),date);
assert.equal(cards[0].tone,'warning');
assert(cards[0].reason.includes('1 из 10'));
console.log('PASS knee symptoms take priority, including combined poor sleep and training');

cards=build(make({...complete,sleep:0,steps:0}),date);
assert(find(cards,'sleep').title.includes('приоритетом'));
assert(!find(cards,'missing'));
cards=build(make({...complete,sleep:24}),date);assert(find(cards,'sleep'));
cards=build(make({...complete,sleep:-1,steps:NaN,pain:99,swelling:undefined,unstable:undefined}),date);
assert(find(cards,'missing').reason.includes('сон'));
assert(find(cards,'missing').reason.includes('колена'));
assert(find(cards,'missing').reason.includes('шаги'));
console.log('PASS zero is a real entry; invalid and absent fields are not treated as normal');

const history={'2026-11-27':{pain:3},'2026-11-29':{unstable:true,sleep:0,steps:99999}};
cards=build(make(complete,history),date);
assert(find(cards,'recent-knee'));assert.equal(cards[0].tone,'warning');
assert(!find(cards,'activity'));
cards=build(make(complete,{'2026-11-29':{unstable:true}}),date);
assert(!find(cards,'recent-knee'));
cards=build(make(complete,{'2026-11-20':{unstable:true}}),date);
assert(!find(cards,'recent-knee'));
console.log('PASS lookback bounded to previous days, no future leakage or stale symptom alert');

cards=build(make({...complete,steps:8000},{'2026-11-27':{steps:4000},'2026-11-26':{steps:5000},'2026-11-25':{steps:6000}}),date);
assert(find(cards,'activity').reason.includes('5'));
assert(find(cards,'activity').text.includes('сравнение'));
cards=build(make({...complete,steps:8000},{'2026-11-27':{steps:0},'2026-11-26':{steps:0},'2026-11-25':{steps:0}}),date);
assert(!find(cards,'activity').title.includes('больше'));
console.log('PASS activity uses personal median with enough records, handles zero baseline');

cards=build(make({...complete,sleep:6},{'2026-11-27':{sleep:5},'2026-11-26':{sleep:6},'2026-11-25':{sleep:6}}),date);
assert(find(cards,'sleep').title.includes('больше внимания'));
assert(find(cards,'sleep').reason.includes('4 записям'));
cards=build(make({...complete,sleep:6},{'2026-11-27':{sleep:5}}),date);
assert(!find(cards,'sleep').reason.includes('В среднем'));
console.log('PASS sleep trend requires at least four observations');

const weights={};for(let i=0;i<14;i++){let dt=new Date(date+'T12:00:00');dt.setDate(dt.getDate()-i);weights[dt.toISOString().slice(0,10)]={...complete,weight:i<7?72:71.5}}
cards=build(make({},weights),date);assert(find(cards,'weight'));assert(find(cards,'weight').reason.includes('+0,5'));
delete weights['2026-11-21'];delete weights['2026-11-20'];delete weights['2026-11-19'];delete weights['2026-11-18'];
cards=build(make({},weights),date);assert(!find(cards,'weight'));
console.log('PASS weight averages require enough observations in both periods');

const state=make({...complete,done:true},{'2026-11-27':{sleep:5,pain:2}}),before=JSON.stringify(state);
function freeze(x){if(x&&typeof x==='object'){Object.values(x).forEach(freeze);Object.freeze(x)}return x}
freeze(state);build(state,date);assert.equal(JSON.stringify(state),before);
assert(!/fetch\(|localStorage|indexedDB/.test(html.slice(start,end)));
console.log('PASS recommendations are read-only and use no network or new storage');
console.log('Recommendation checks passed.');
