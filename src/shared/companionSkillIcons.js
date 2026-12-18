'use strict';
// Reuse the game's pixel icon library. Stable skill IDs, never the skill category,
// choose each reviewed skill's default. Templates may override individual icons.
const rows={
 egret:[['signature','破曉斬','swords'],['egret_gate_thrust','守門刺','dagger'],['egret_night_watch','夜哨','helmet'],['egret_rearguard_flash','斷後一閃','fire'],['egret_comrade_oath','同袍之誓','ring'],['egret_breach_thrust','缺口突刺','shard'],['egret_daybreak_call','天光號令','flag'],['egret_hold_until_dawn','守至破曉','sun'],['egret_reunion_vow','重逢之約','dove']],
 healer:[['signature','歸息','heart'],['healer_field_bandage','止血包紮','cross'],['healer_staff_tap','杖柄輕擊','wand'],['healer_roadside_rest','行路歇息','pouch'],['healer_herbal_aid','草藥急救','potion'],['healer_travel_words','同行勉勵','music'],['healer_rainy_clinic','雨夜診療','tunic'],['healer_names_in_notebook','苦藥制敵','mask'],['healer_light_on_the_way','歸途有燈','bell']],
 tactician:[['signature','同心策','scroll'],['tactician_probe_move','試探落子','dice'],['tactician_steady_plan','穩陣小策','shield'],['tactician_cracked_piece','裂棋提醒','quill'],['tactician_break_the_game','破局一手','hammer'],['tactician_regroup_order','歸陣號令','compass'],['tactician_leave_no_one','虛實之局','orb'],['tactician_everyone_returns','全員歸來','boots'],['tactician_people_beyond_board','棋外之人','scales']],
};
const url=icon=>`/rpg-icons/pixel-v1/${icon}.png`;
const defaults=Object.fromEntries(Object.entries(rows).map(([key,skills])=>[key,Object.fromEntries(skills.map(([id,,icon])=>[id,url(icon)]))]));
const options=Object.values(rows).flat().map(([,name,icon])=>[url(icon),`${name} · ${icon}`]);
function resolveSkillIcon(key,id,custom){return custom||defaults[key]?.[id]||url('orb');}
module.exports={resolveSkillIcon,skillIconCatalog:{defaults,options}};
