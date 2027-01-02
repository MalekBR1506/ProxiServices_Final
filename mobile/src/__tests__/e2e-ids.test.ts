// The Maestro flows (e2e/flows) find the elements by testID. This test fails when a flow uses an id
// that no file of the app has any more, so a renamed testID does not break the flows unnoticed.
// (It reads the folders from mobile/, where `npm test` runs. No @types/node is declared here, so the
// Node module is typed by hand.)
type Entry = { name: string; isDirectory(): boolean };
const fs = jest.requireActual<{
  readdirSync(path: string): string[];
  readdirSync(path: string, options: { withFileTypes: true }): Entry[];
  readFileSync(path: string, encoding: 'utf8'): string;
}>('fs');

const FLOWS = '../e2e/flows';

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = `${dir}/${entry.name}`;
    if (entry.isDirectory()) return entry.name === '__tests__' ? [] : sourceFiles(full);
    return /\.tsx?$/.test(entry.name) ? [full] : [];
  });
}

const escapeRegExp = (text: string) => text.replace(/[.*+?^()|[\]\\]/g, '\\$&');

describe('the testIDs of the Maestro flows', () => {
  const flows = fs.readdirSync(FLOWS).filter((name) => name.endsWith('.yaml'));
  const source = sourceFiles('src')
    .map((file) => fs.readFileSync(file, 'utf8'))
    .join('\n');

  // An id built with a value in the app (`day-${day}`, `tab-${tab.name}`) is a pattern: day-.+
  const templates = [...source.matchAll(/(?:testID=\{|tabBarButtonTestID: )`([^`]+)`/g)].map(
    (match) => new RegExp(`^${escapeRegExp(match[1]).replace(/\$\{[^}]*\}/g, '.+')}$`),
  );

  // A flow id like `day-${output.day}` or `open-.*` is compared as an example of such a pattern.
  const exists = (id: string) => {
    const example = id.replace(/\$\{[^}]*\}/g, 'x').replace(/\.\*/g, 'x');
    return source.includes(`testID="${id}"`) || templates.some((pattern) => pattern.test(example));
  };

  it('has the login flows of the three roles, the booking, the acceptance and the review', () => {
    expect(flows).toEqual(
      expect.arrayContaining([
        'login-client.yaml',
        'login-provider.yaml',
        'login-admin.yaml',
        'client-book.yaml',
        'provider-accept.yaml',
        'client-review.yaml',
      ]),
    );
  });

  it.each(flows)('%s only uses ids that a screen has', (flow) => {
    const text = fs.readFileSync(`${FLOWS}/${flow}`, 'utf8');
    const ids = [...text.matchAll(/^\s*id:\s*'([^']+)'/gm)].map((match) => match[1]);
    for (const id of ids) {
      expect({ id, found: exists(id) }).toEqual({ id, found: true });
    }
  });
});
