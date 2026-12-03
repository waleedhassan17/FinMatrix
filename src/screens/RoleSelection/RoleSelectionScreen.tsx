// ═══════════════════════════════════════════════════════
// FinMatrix — Choose your portal (role selection)
// ═══════════════════════════════════════════════════════
// The first screen a returning user sees, and the start of the sign-in flow,
// so it is built from the same auth kit (components/auth/AuthUI) as every
// screen after it: the navy header, then the three portals as rows of one
// card, divided by hairlines — one choice, not three competing boxes.
//
// THREE DOORS, ONE TAP. Each card is a door, not an option: tapping it opens
// that portal's sign-in. Two steps (pick, then Continue) bought nothing for a
// choice this small and this easy to undo — sign-in has a back arrow — and
// left a disabled grey button as the most prominent thing on the first
// screen.
//
// THE DOOR IS CHECKED. The portal picked here is posted with the credentials
// and the server refuses an account that belongs on another door
// (WRONG_PORTAL) before issuing a token; sign-in then offers the right door.
// Portal names, icons and copy live in models/signInPortalModel so this
// screen and sign-in can never describe a door differently.

import React from 'react';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  AuthLayout,
  AuthHeader,
  AuthFooterBar,
  AuthLinkList,
} from '../../components/auth/AuthUI';
import { ROUTES } from '../../navigations-maps/Base';
import { useAppDispatch } from '../../hooks/useReduxHooks';
import { setRole } from './roleSelectionSlice';
import { setSelectedRole } from '../Auth/authSlice';
import { clearSignInError } from '../Auth/SignIn/signInSlice';
import {
  PORTAL_ORDER,
  SIGN_IN_PORTALS,
  type SignInPortal,
} from '../../models/signInPortalModel';
import type { RootStackParamList } from '../../types';

type RoleSelectionNavigationProp = NativeStackNavigationProp<
  RootStackParamList,
  'RoleSelection'
>;

interface Props {
  navigation: RoleSelectionNavigationProp;
}

const RoleSelectionScreen: React.FC<Props> = ({ navigation }) => {
  const dispatch = useAppDispatch();

  const choose = (portal: SignInPortal) => {
    dispatch(setRole(portal));
    dispatch(setSelectedRole(portal));
    // A refusal left over from another door must not greet this one.
    dispatch(clearSignInError());
    navigation.navigate(ROUTES.SIGN_IN, { role: portal });
  };

  // Only an owner can create their own account; staff and riders are created
  // by their company. So the way in for someone new is the business one.
  const register = () => {
    dispatch(setRole('admin'));
    dispatch(setSelectedRole('admin'));
    navigation.navigate(ROUTES.SIGN_UP, { role: 'admin' });
  };

  return (
    <AuthLayout
      overlap
      inlineActions
      header={<AuthHeader title="Sign in to FinMatrix" subtitle="Choose how you sign in." />}
      footer={
        <AuthFooterBar
          prompt={{
            text: 'New to FinMatrix?',
            action: 'Register your business',
            onPress: register,
          }}
        />
      }>
      <AuthLinkList
        rows={PORTAL_ORDER.map(portal => {
          const p = SIGN_IN_PORTALS[portal];
          return {
            key: portal,
            icon: p.icon,
            title: p.title,
            description: p.audience,
            note: p.credentialHint,
            accessibilityHint: 'Opens sign-in',
            testID: `portal-${portal}`,
            onPress: () => choose(portal),
          };
        })}
      />
    </AuthLayout>
  );
};

export default RoleSelectionScreen;
