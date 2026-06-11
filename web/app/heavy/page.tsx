import { Chart, registerables } from 'chart.js';
import _ from 'lodash';
import moment from 'moment';

// Touch the imports at module scope so tree-shaking cannot drop them.
const REGISTERED = registerables.length;
const STAMP = moment().toISOString();
const SUMMARY = _.mapValues({ a: 1, b: 2, c: 3 }, (v) => v * 10);

export default function HeavyPage() {
  return (
    <main style={{ fontFamily: 'system-ui, sans-serif', padding: 32 }}>
      <h1>Heavy route</h1>
      <p>Chart.js registerables loaded: {REGISTERED}</p>
      <p>Built at: {STAMP}</p>
      <pre>{JSON.stringify(SUMMARY, null, 2)}</pre>
      <p>
        This page intentionally pulls in <code>chart.js</code>, <code>lodash</code>, and{' '}
        <code>moment</code> so the analyzer surfaces large initial-route chunks.
      </p>
      <p>
        <small>Chart class available: {typeof Chart === 'function' ? 'yes' : 'no'}</small>
      </p>
    </main>
  );
}
