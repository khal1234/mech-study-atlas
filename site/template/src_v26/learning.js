// The build supplies only IDs whose whole public item matched the previous
// chapter. A mark, timestamp or cancellation in this edition wins as a unit.
function carryChapterMarks(current, carry) {
  if (!carry || !carry.source || !Array.isArray(carry.ids)) return current;
  var previous;
  try { previous = JSON.parse(localStorage.getItem(carry.source + ':learning:v1')); } catch (_) { return current; }
  if (!previous || typeof previous !== 'object' || Array.isArray(previous)) return current;
  function has(obj, key) { return Object.prototype.hasOwnProperty.call(obj || {}, key); }
  carry.ids.forEach(function(key) {
    var parts = key.indexOf(':'), id = key.slice(parts + 1);
    var field = key.slice(0, parts) === 'tb' ? 'tbMarks' : 'probMarks';
    if (has(current[field], id) || has(current.markAt, key) || has(current.markReset, key)) return;
    var grade = (previous[field] || {})[id];
    if (grade !== 'x' && grade !== 'o' && grade !== 'tri') return;
    var stamps = previous.markAt || {}, resets = previous.markReset || {};
    (current[field] || (current[field] = {}))[id] = grade;
    if (Number.isFinite(stamps[key])) (current.markAt || (current.markAt = {}))[key] = stamps[key];
    if (Number.isSafeInteger(resets[key]) && resets[key] >= 0) (current.markReset || (current.markReset = {}))[key] = resets[key];
  });
  return current;
}
