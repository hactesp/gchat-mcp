import test from 'node:test';
import assert from 'node:assert/strict';
import { spaceName, getMessage, cardText } from '../src/chatApi.js';

test('cardText reads legacy cards and cardsV2, stripping HTML', () => {
  const m = {
    cards: [{ header: { title: 'PR Opened', subtitle: 'hivo-org/rise2' },
      sections: [{ widgets: [{ textParagraph: { text: '<b>#7946</b> Records<br>report' } }, { buttons: [{ textButton: { text: 'Open' } }] }] }] }],
    cardsV2: [{ cardId: 'x', card: { sections: [{ widgets: [{ decoratedText: { topLabel: 'Author', text: 'John' } }] }] } }],
  };
  assert.equal(cardText(m), 'PR Opened\nhivo-org/rise2\n#7946 Records\nreport\nOpen\nAuthor\nJohn');
  assert.equal(cardText({}), '');
});

test('spaceName adds the spaces/ prefix once', () => {
  assert.equal(spaceName('AAAA'), 'spaces/AAAA');
  assert.equal(spaceName('spaces/AAAA'), 'spaces/AAAA');
});

test('getMessage rejects names that are not message resources', async () => {
  await assert.rejects(() => getMessage({ name: 'spaces/AAAA' }), /spaces\/AAAA\/messages\/BBBB/);
  await assert.rejects(() => getMessage({ name: '../../etc' }), /must look like/);
});

import { isIgnoredSpace } from '../src/config.js';

test('isIgnoredSpace matches by id, name substring and type', () => {
  const cfg = { ignoreSpaces: ['AAAA'], ignoreNames: ['standup'], ignoreTypes: ['DIRECT_MESSAGE'] };
  assert.equal(isIgnoredSpace({ name: 'spaces/AAAA' }, cfg), true);
  assert.equal(isIgnoredSpace({ name: 'spaces/B', displayName: 'Weekly StandUp - Oct 8' }, cfg), true);
  assert.equal(isIgnoredSpace({ name: 'spaces/C', type: 'DIRECT_MESSAGE' }, cfg), true);
  assert.equal(isIgnoredSpace({ name: 'spaces/D', displayName: 'CORE Team', type: 'SPACE' }, cfg), false);
  assert.equal(isIgnoredSpace({ name: 'spaces/AAAAB' }, cfg), false);
});
