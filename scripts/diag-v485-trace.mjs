// Installed by Playwright in the isolated match page before matchmaking.
export function installTrace() {
 const create = LegacyParity.createReplica;
 LegacyParity.createReplica = function (game, room, ...args) {
  const trace = lab.trace = {side: room.side, frames: [], snapshots: [], replay:[], opts:game.opts};
  const camera = game.v440View;
  game.v440View = function(...args) {
   const view = camera.apply(this,args);
   if(frame)frame.view={cam:{...view.cam},target:{...view.target}};
   return view;
  };
  const render = game.render, player = game.renderPlayer;
  let seq, frame;
  game.render = function (...args) {
   frame = {t: performance.now(), seq, active: game.active, stick: {...game.stick}, sprint:game.sprint,
    camera: [game.cameraX, game.cameraZ], ball: [game.ball.x, game.ball.y, game.ball.z, game.ball.owner],
    players: []};
   trace.frames.push(frame);
   try { return render.apply(this, args); } finally { frame = null; }
  };
  game.renderPlayer = function (p, i) {
   if (frame) frame.players.push([i,p.x,p.z,p.face,p.vx,p.vz,p.anim,p.v41Pose?.kind,p.v41Pose?.elapsed,p.slide?.elapsed,p.diveTimer]);
   return player.apply(this, arguments);
  };
  const replica = create.call(this, game, room, ...args), apply = replica.apply;
  replica.apply = function (s) {
   seq = s.seq;
   if(trace.replay.length<160 && (trace.replay.length || (!s.waiting&&!s.restart&&!s.paused&&!s.stadium?.intro)))
    trace.replay.push({t:performance.now(),s:structuredClone(s)});
   trace.snapshots.push({t:performance.now(),seq,tick:s.tick,active:s.active,ack:s.inputAck,side:room.side,
    ordinary:!(s.paused||s.waiting||s.onHalf||s.restart||s.goalFlow||s.offside||s.stadium?.intro||s.drama||s.shootout),
    players:s.players.map(p=>[p.x,p.z,p.face,p.vx,p.vz,p.anim]),ball:[s.ball.x,s.ball.y,s.ball.z,s.ball.owner]});
   return apply.call(this,s);
  };
  return replica;
 };
}
