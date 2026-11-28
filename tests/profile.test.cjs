const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const core=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].find(x=>x[1].includes('// Profile rules.'))[1];
const ctx=vm.createContext({});vm.runInContext(core,ctx);
const {initialProfileDraft,validateProfileDraft,completeProfile,estimateNutrition,profileTargets,weightGoalProgress,getUserProfile,installProfileSettings}=vm.runInContext('({initialProfileDraft,validateProfileDraft,completeProfile,estimateNutrition,profileTargets,weightGoalProgress,getUserProfile,installProfileSettings})',ctx);
const today='2026-11-28',tracks={food:true,weight:true,training:true,steps:true,sleep:true,measurements:false,knee:false};
const draft=(goal,extra={})=>({goal,startWeight:80,targetWeight:goal==='lose'?70:goal==='gain'?85:null,startDate:today,nutritionMode:'manual',calorieGoal:2400,proteinGoal:120,musclePriority:false,tracking:{...tracks},restrictions:false,...extra});
let blank={goal:0,custom:[],days:{}};
let p=initialProfileDraft(blank,today);assert.equal(p.goal,'');assert.equal(p.calorieGoal,null);assert.equal(p.targetWeight,null);assert.equal(p.startWeight,null);assert.equal(p.tracking.knee,false);
assert.equal(getUserProfile(blank),null);
console.log('PASS new visitor has no inherited calorie, weight or knee target');

const legacy={goal:2650,custom:[['Тест',100,10,2,3]],days:{'2026-11-26':{foods:[],weight:72.4,pain:0,photo:'data:image/png;base64,VEVTVA=='}},favorite:[['Тест',100,10,2,3,100,'Обед']],barcodes:{12345678:0},extra:{preserve:true}},before=JSON.stringify(legacy);
p=initialProfileDraft(legacy,today);assert.equal(p.startWeight,72.4);assert.equal(p.calorieGoal,2650);assert.equal(p.goal,'');assert.equal(p.targetWeight,null);assert.equal(p.tracking.knee,true);assert.equal(JSON.stringify(legacy),before);
let saved=completeProfile(draft('gain',{startWeight:72.4,targetWeight:76}),null,today);
const updated={...legacy,profile:saved,goal:saved.calorieGoal};assert.equal(JSON.stringify(updated.days),JSON.stringify(legacy.days));assert.equal(JSON.stringify(updated.custom),JSON.stringify(legacy.custom));assert.equal(JSON.stringify(updated.favorite),JSON.stringify(legacy.favorite));
console.log('PASS legacy diary, photos, barcodes, templates and unknown fields are read without migration');
let newState={goal:0,days:{},custom:[]};installProfileSettings(newState,completeProfile(draft('gain'),null,today),today);assert.equal(newState.days[today].weight,80);
const existingDay={goal:2650,days:{[today]:{weight:82,foods:[['Тест',100,10,2,3,100]]}},custom:[]},existingBefore=JSON.stringify(existingDay.days);installProfileSettings(existingDay,completeProfile(draft('gain'),null,today),today);assert.equal(JSON.stringify(existingDay.days),existingBefore);
console.log('PASS setup records an initial weight only when that day has no weight, never replacing an entry');

for(const goal of ['lose','gain','maintain','diary']){const complete=completeProfile(draft(goal),null,today);assert.equal(complete.completed,true);assert(getUserProfile({profile:complete}));assert.equal(validateProfileDraft(complete).length,0)}
assert(validateProfileDraft(draft('lose',{targetWeight:90})).length);
assert(validateProfileDraft(draft('gain',{targetWeight:70})).length);
assert(validateProfileDraft(draft('lose',{targetWeight:80})).length);
assert(validateProfileDraft(draft('maintain',{tracking:Object.fromEntries(Object.keys(tracks).map(k=>[k,false]))})).length);
console.log('PASS four goals validate weight direction and at least one tracked metric');

p=completeProfile(draft('diary',{musclePriority:true,age:30,height:180,sex:'male',nutritionMode:'auto'}),null,today);
assert.equal(p.nutritionMode,'none');assert.equal(p.calorieGoal,null);assert.equal(p.proteinGoal,null);assert.equal(p.targetWeight,null);assert.equal(p.musclePriority,false);assert(!('age'in p));
assert.equal(profileTargets({profile:p,goal:9999}).calories,null);assert.equal(profileTargets({profile:p}).protein,null);
p=completeProfile(draft('gain',{nutritionMode:'none'}),null,today);assert.equal(profileTargets({profile:p}).calories,null);assert.equal(profileTargets({profile:p}).protein,null);
console.log('PASS diary/no-target modes suppress nutrition targets even with stale legacy values');

const auto=draft('maintain',{nutritionMode:'auto',age:30,height:180,sex:'male',activity:'low',autoEligible:true});
assert.equal(estimateNutrition(auto).calories,2500);
assert.equal(estimateNutrition({...auto,goal:'lose'}).calories,2250);
assert.equal(estimateNutrition({...auto,goal:'gain',musclePriority:true}).calories,2750);
assert.equal(estimateNutrition({...auto,goal:'gain',musclePriority:true}).protein,128);
assert.equal(estimateNutrition(auto).protein,null);
assert.equal(estimateNutrition({...auto,goal:'lose',musclePriority:true}).protein,null);
assert.throws(()=>estimateNutrition({...auto,age:17}));
assert.throws(()=>estimateNutrition({...auto,autoEligible:false}));
assert.throws(()=>estimateNutrition({...auto,sex:''}));
assert.throws(()=>estimateNutrition({...auto,activity:'unknown'}));
assert.throws(()=>estimateNutrition({...auto,goal:'lose',startWeight:50}));
assert.throws(()=>estimateNutrition({...auto,age:100,height:120,startWeight:30,sex:'female'}));
console.log('PASS preliminary calculation, activity, eligibility and out-of-scope guards');

p=completeProfile(draft('lose'),null,today);
assert.equal(weightGoalProgress(p,75).percent,50);assert.equal(weightGoalProgress(p,69).reached,true);assert.equal(weightGoalProgress(p,85).percent,0);
p=completeProfile(draft('gain',{targetWeight:90}),null,today);
assert.equal(weightGoalProgress(p,85).percent,50);assert.equal(weightGoalProgress(p,91).percent,100);
assert.equal(weightGoalProgress(completeProfile(draft('maintain'),null,today),80),null);
assert.equal(weightGoalProgress(completeProfile(draft('diary'),null,today),80),null);
console.log('PASS progress works for gain/loss and is absent for diary/maintenance');

p=completeProfile(draft('gain'),null,'2026-11-01');
let edit=initialProfileDraft({profile:p,days:{[today]:{weight:83}},goal:2400},today);
assert.equal(edit.startWeight,80);
let resaved=completeProfile({...edit,calorieGoal:2600},p,today);
assert.equal(resaved.startDate,'2026-11-01');assert.equal(resaved.startWeight,80);
resaved=completeProfile({...edit,targetWeight:90},p,today);assert.equal(resaved.startDate,today);
assert(validateProfileDraft(draft('maintain',{proteinGoal:700})).length);
assert(validateProfileDraft(draft('maintain',{calorieGoal:1000,proteinGoal:300})).length);
console.log('PASS editing nutrition preserves goal baseline; bad manual values are rejected');

const recStart=html.indexOf('// Recommendation rules:'),recEnd=html.indexOf('// Recommendation rendering.',recStart);
const recommend=vm.runInContext(html.slice(recStart,recEnd)+'\nbuildDayRecommendations',ctx);
const record={foods:[],sleep:5,steps:9000,weight:80,unstable:true,done:true};
p=completeProfile(draft('diary',{tracking:{...tracks,knee:false,training:false,sleep:false,steps:false,weight:false,food:true},restrictions:false}),null,today);
let cards=recommend({profile:p,days:{[today]:record}},today);
assert(!cards.some(x=>['knee','sleep','activity','recovery','weight'].includes(x.id)));
assert(!cards.some(x=>/реабилитац|колен/.test(x.text)));
assert(!/75,0 кг|75 кг|До ориентира белка:.*140|Ориентир — небольшой профицит/.test(html));
console.log('PASS disabled metrics and personal rehabilitation advice do not leak into other profiles');
assert.equal(getUserProfile({profile:{version:1,completed:true,goal:'maintain',tracking:tracks}}),null);
console.log('PASS incomplete restored profile is detected for setup instead of rendering invalid values');
console.log('Profile checks passed.');
