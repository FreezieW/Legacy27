// Loaded only by the isolated browser preflight child.
import {AuthorityMatch} from '../server/v40/authority.mjs';

const contact = new WeakMap();
for (const name of ['tick', 'input']) {
 const original = AuthorityMatch.prototype[name];
 AuthorityMatch.prototype[name] = function (...args) {
  const before = this.game.ball.owner;
  const result = original.apply(this, args);
  if (before !== this.game.ball.owner) contact.set(this, {at: Date.now(), from: before, owner: this.game.ball.owner});
  return result;
 };
}
const snapshot = AuthorityMatch.prototype.snapshot;
AuthorityMatch.prototype.snapshot = function () {
 return {...snapshot.call(this), labContact: contact.get(this), labSnapshotAt: Date.now()};
};
