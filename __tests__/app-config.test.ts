import app from '../app.json';

/** A cloud build failed because the Android name contained “return”, a Java keyword. */
it('has an Android package name that Java accepts', () => {
  const words = 'abstract assert boolean break byte case catch char class const continue default do double else enum extends final finally float for goto if implements import instanceof int interface long native new package private protected public return short static strictfp super switch synchronized this throw throws transient try void volatile while true false null'.split(' ');
  const parts = app.expo.android.package.split('.');
  expect(parts.length).toBeGreaterThan(1);
  for (const p of parts) {
    expect(p).toMatch(/^[a-z][a-z0-9_]*$/);
    expect(words).not.toContain(p);
  }
});
