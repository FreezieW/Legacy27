// Additive objective group, outside the immutable Season 1 configuration.
const definitions=[['games',5,250],['games',10,500],['games',20,750],['games',30,1000],['goals',10,250],['goals',25,500],['goals',50,750],['wins',5,250],['wins',10,500],['wins',20,1000],['assists',10,250],['assists',25,500],['clean',5,500],['clean',10,750]];
const title={games:'Spiele abschließen',goals:'Tore erzielen',wins:'Spiele gewinnen',assists:'Vorlagen geben',clean:'Spiele zu null'};
export function grindGroup(release){
 if(!Number.isFinite(release))return null;
 return {id:'season-grind',title:'SEASON GRIND',description:'14 kumulative Aufgaben · 7.750 XP · Fortschritt ab V48.8',release:new Date(release).toISOString(),tasks:definitions.map(([metric,target,xp])=>({id:metric+'-'+target,title:target+' '+title[metric],metric,target,reward:{xp}}))};
}
