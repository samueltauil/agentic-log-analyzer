import _ from 'lodash';
import moment from 'moment';

export default function HomePage() {
  const greeting = _.startCase('bundle analyzer demo');
  const now = moment().format('YYYY-MM-DD HH:mm:ss');
  const sample = _.chunk(_.range(0, 12), 4);

  return (
    <main style={{ fontFamily: 'system-ui, sans-serif', padding: 32 }}>
      <h1>{greeting}</h1>
      <p>Rendered at {now}</p>
      <p>
        This route deliberately imports full <code>lodash</code> and <code>moment</code>{' '}
        so the bundle analyzer has something interesting to flag.
      </p>
      <pre>{JSON.stringify(sample, null, 2)}</pre>
      <p>
        See <a href="/heavy">/heavy</a> for a route that also pulls in chart.js.
      </p>
    </main>
  );
}
