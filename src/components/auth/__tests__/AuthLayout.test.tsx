// Edge to edge, the sign-in pages run under the system navigation bar. On
// 3-button navigation the page's last line — Help · Privacy · Version — sat
// under the bar's buttons. A pinned action bar clears the bar itself; any other
// page has to.
jest.mock('@expo/vector-icons', () => ({ Feather: 'Feather' }));
jest.mock('react-native-svg', () => ({ __esModule: true, default: 'Svg', Path: 'Path', Rect: 'Rect' }));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: 'SafeAreaView',
  useSafeAreaInsets: () => ({ top: 24, bottom: 48, left: 0, right: 0 }),
}));

import React from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import renderer, { act, type ReactTestRenderer } from 'react-test-renderer';

import { AUTH, AuthLayout } from '../AuthUI';

const NAV_BAR = 48;

const pageBottom = (layout: React.ReactElement): number | string | undefined => {
  let tree!: ReactTestRenderer;
  act(() => { tree = renderer.create(layout); });
  const scroll = tree.root.findByType(ScrollView);
  const bottom = StyleSheet.flatten(scroll.props.contentContainerStyle).paddingBottom;
  act(() => tree.unmount());
  return bottom as number | string | undefined;
};

describe('AuthLayout — the bottom of the page', () => {
  it('clears the navigation bar on a page with no action bar', () => {
    expect(pageBottom(<AuthLayout><Text>Welcome</Text></AuthLayout>)).toBe(AUTH.space.lg + NAV_BAR);
  });

  it('clears it when the actions follow the content (sign-in, reset)', () => {
    const page = (
      <AuthLayout inlineActions footer={<Text>Sign in</Text>}>
        <Text>Email</Text>
      </AuthLayout>
    );
    expect(pageBottom(page)).toBe(AUTH.space.lg + NAV_BAR);
  });

  it('leaves it to a pinned action bar, which clears it itself', () => {
    const page = (
      <AuthLayout footer={<Text>Create account</Text>}>
        <Text>Company name</Text>
      </AuthLayout>
    );
    expect(pageBottom(page)).not.toBe(AUTH.space.lg + NAV_BAR);
  });
});
