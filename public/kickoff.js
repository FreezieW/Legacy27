// Canonical field-space kickoff. Presentation mirrors the second half separately.
const mid=52.5,cy=34,radius=9.15+.04;
export function kickoffPositions(m,team,taker){for(const p of m.players){if(p.sentOff)continue;const s=p.t?-1:1;if(p.id===taker){p.x=mid-s*.75;p.y=cy;continue}const ownProgress=p.t?105-p.homeX:p.homeX;p.x=mid-s*(mid-Math.max(2,Math.min(50.5,ownProgress*.66)));p.y=p.homeY;const dx=p.x-mid,dy=p.y-cy,d=Math.hypot(dx,dy);if(p.t!==team&&d<radius){p.x=mid+dx*radius/Math.max(.001,d);p.y=cy+dy*radius/Math.max(.001,d)}}}
export function kickoffTaker(m,team){return m.players.find(p=>p.t===team&&!p.sentOff&&p.n===9)||m.players.find(p=>p.t===team&&!p.sentOff&&p.n>0)||m.players.find(p=>p.t===team&&!p.sentOff)}
