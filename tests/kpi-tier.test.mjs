import test from 'node:test';
import assert from 'node:assert/strict';

function getKpiTierLabel(score) {
  const safeScore = Math.max(0, Math.min(100, Number.isFinite(score) ? score : 0));
  if (safeScore >= 90) return 'Sangat Baik';
  if (safeScore >= 80) return 'Cukup Baik';
  return 'Perlu Perhatian';
}

test('kategori KPI mengelompokkan skor dengan benar dan aman', () => {
  assert.equal(getKpiTierLabel(96), 'Sangat Baik');
  assert.equal(getKpiTierLabel(85), 'Cukup Baik');
  assert.equal(getKpiTierLabel(72), 'Perlu Perhatian');
  assert.equal(getKpiTierLabel(150), 'Sangat Baik');
  assert.equal(getKpiTierLabel(-10), 'Perlu Perhatian');
});