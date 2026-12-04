// One window hands over a sign-in on the staff and rider screens alike: a new
// account, a reset, and "show it again".
jest.mock('@expo/vector-icons', () => ({ Feather: 'Feather' }));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(() => Promise.resolve(true)) }));

import React from 'react';
import { Share, Text } from 'react-native';
import renderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import * as Clipboard from 'expo-clipboard';

import CredentialsModal, { type CredentialsModalProps } from '../CredentialsModal';

const base: CredentialsModalProps = {
  visible: true,
  title: 'Sign-in details',
  message: 'What Saim signs in with. Showing it is recorded.',
  username: 'mpqyjn.saim',
  password: 'Kx7-pq2-Lm9',
  onClose: jest.fn(),
};

const mount = (props: Partial<CredentialsModalProps> = {}) => {
  let tree!: ReactTestRenderer;
  act(() => { tree = renderer.create(<CredentialsModal {...base} {...props} />); });
  return tree;
};
const texts = (tree: ReactTestRenderer) =>
  tree.root.findAllByType(Text).map(t => [].concat(t.props.children).filter(c => typeof c !== 'object').join(''));
const button = (tree: ReactTestRenderer, title: string) =>
  tree.root.findAll(n => n.props.title === title && typeof n.props.onPress === 'function')[0];

beforeEach(() => jest.clearAllMocks());

describe('CredentialsModal', () => {
  it('copies a value and says so on the row itself', async () => {
    const tree = mount();
    const row = tree.root.findAll(
      n => n.props.accessibilityLabel === 'Password Kx7-pq2-Lm9. Tap to copy' && typeof n.props.onPress === 'function',
    )[0];

    await act(async () => { await row.props.onPress(); });

    expect(Clipboard.setStringAsync).toHaveBeenCalledWith('Kx7-pq2-Lm9');
    expect(texts(tree)).toContain('Copied');
    act(() => tree.unmount());
  });

  it('shares the username and password as one message', () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: Share.sharedAction });
    const tree = mount({ shareHeading: 'FinMatrix rider login' });

    act(() => { button(tree, 'Share').props.onPress(); });

    expect(share).toHaveBeenCalledWith({
      message: 'FinMatrix rider login\nUsername: mpqyjn.saim\nPassword: Kx7-pq2-Lm9',
    });
    share.mockRestore();
  });

  it('with no stored password, says what to do and offers nothing to share', () => {
    const tree = mount({
      password: null,
      shareHeading: 'FinMatrix rider login',
      missingPassword: 'Not stored — use Reset password to issue a new one.',
    });

    expect(texts(tree)).toContain('Not stored — use Reset password to issue a new one.');
    expect(button(tree, 'Share')).toBeUndefined();
    expect(button(tree, 'Done')).toBeDefined();
  });

  it('closes on Done', () => {
    const onClose = jest.fn();
    const tree = mount({ onClose });
    act(() => { button(tree, 'Done').props.onPress(); });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
