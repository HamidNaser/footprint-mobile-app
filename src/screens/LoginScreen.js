import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  ActivityIndicator,
  Alert,
  Linking,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Google from 'expo-auth-session/providers/google';
import * as Facebook from 'expo-auth-session/providers/facebook';
import Constants from 'expo-constants';
import * as WebBrowser from 'expo-web-browser';
import NetInfo from '@react-native-community/netinfo';
import { useAuth } from '../context/AuthContext';
import { makeStyles } from '../theme/makeStyles';
import { useLook } from '../theme/LookProvider';
import { googleAuthConfig, isGoogleOAuthConfigured, GOOGLE_SCOPES } from '../config/oauth.config';
import {
  GOOGLE_NOT_AVAILABLE,
  GOOGLE_CANCELLED,
  GOOGLE_DID_NOT_WORK,
  GOOGLE_OFFLINE,
  googleFailureMessage,
} from './googleSignInMessages';
import ForgotPasswordModal from '../components/auth/ForgotPasswordModal';
import { privacyPolicyUrl, termsUrl } from '../config/web.config';
// 074 (T055, US2, fix round 1): the code step of a two-step sign-in, rendered in this screen's
// own place -- the same pattern `ForgotPasswordModal` already uses here (held in local state,
// shown instead of/over the ordinary form) rather than a separate navigator route. Mirrors the
// web's `LoginPage.jsx`, which holds `challenge` in its own state and renders `SecondStepForm` in
// place of the password form while it is set.
import SecondStepSignInScreen from './SecondStepSignInScreen';

// Complete auth session for web browser redirect
WebBrowser.maybeCompleteAuthSession();

// Feature 043: Facebook sign-in. The app id reaches the app only through the EAS variable
// FACEBOOK_APP_ID, exposed by app.config.js as `extra.facebookAppId`. Only these two
// permissions are asked for (FR-012): no friends, posts or photos.
const FACEBOOK_SCOPES = ['public_profile', 'email'];
// The hook cannot be skipped when no app id is set (hooks are unconditional) and it throws
// without a client id, so it gets an obviously fake one; promptAsync is never called then.
const FACEBOOK_PLACEHOLDER_APP_ID = 'facebook-not-configured';

/**
 * 074 FR-012 / US5 Acceptance Scenario 3 (whole-branch review fix, Important 7): "Given the
 * protected storage cannot be used (the phone refuses it), Then the app does not fall back to
 * ordinary storage: it asks the person to sign in each time **and says why**."
 *
 * The not-falling-back half was built in `SecureTokenStore.js`, which keeps the pair in memory
 * for the process and nothing else, and reports that through `isMemoryOnly()` -- but nothing
 * read it, so the person was simply signed out on every launch with no explanation. Said here
 * because the sign-in screen is where the consequence is met: this is the screen they are sent
 * back to each time.
 *
 * Deliberately says what happens and why in the person's own terms, and never the mechanism --
 * no Keychain, no Keystore, no "secure storage", no "token". It is shown on both the sign-in and
 * the sign-up side: the phone is the same phone either way.
 */
const SIGN_IN_NOT_KEPT_NOTICE =
  'This phone would not let FootPrint keep your sign-in, so you will need to sign in each time '
  + 'you open the app.';

const FACEBOOK_MESSAGES = {
  notAvailable: 'Facebook sign-in is not available yet.',
  emailRequired: 'FootPrint needs an email address. Please use email and password, or Google, instead.',
  didNotWork: 'Facebook sign-in did not work. Please try again.',
  cancelled: 'Facebook sign-in was cancelled.',
  offline: 'Cannot connect to the server. Please check your connection and try again.',
};

const getFacebookAppId = () => {
  const id = Constants.expoConfig?.extra?.facebookAppId;
  return typeof id === 'string' && id.trim() ? id.trim() : null;
};

// fetch in React Native rejects with a TypeError "Network request failed" when offline.
const isNetworkError = (err) =>
  /network request failed|network error|failed to fetch/i.test(err?.message || '');

// The person only ever sees one of the plain sentences above -- never a status code or
// the raw error text.
const facebookFailureMessage = (err) => {
  if (isNetworkError(err)) return FACEBOOK_MESSAGES.offline;
  switch (err?.errorCode) {
    case 'SOCIAL_EMAIL_REQUIRED': return FACEBOOK_MESSAGES.emailRequired;
    case 'PROVIDER_NOT_CONFIGURED': return FACEBOOK_MESSAGES.notAvailable;
    default: return FACEBOOK_MESSAGES.didNotWork;
  }
};
const GOOGLE_EXCHANGE_TIMEOUT_MS = 30000;

export default function LoginScreen() {
  const styles = useStyles();
  const { palette } = useLook();
  const [isSignUp, setIsSignUp] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [isFacebookLoading, setIsFacebookLoading] = useState(false);
  // A calm, non-error line (cancelled, not available) -- shown in grey, not red.
  const [notice, setNotice] = useState('');
  const [forgotVisible, setForgotVisible] = useState(false);
  const [error, setError] = useState('');
  // 074 (T055, US2, fix round 1): set when `login()` returns `{ twoStepRequired, challenge }` --
  // a correct password on a two-step account, FR-003 -- and cleared on a successful second step
  // or on "Back to log in". While set, this screen renders `SecondStepSignInScreen` in its place
  // (see the early return below) instead of the password form.
  const [challenge, setChallenge] = useState(null);

  const {
    login, register, loginWithGoogle, loginWithApple, loginWithFacebook,
    // FR-012 / US5 AS-3 (whole-branch review fix, Important 7): see `SIGN_IN_NOT_KEPT_NOTICE`.
    protectedStorageUnavailable,
  } = useAuth();

  // Google Auth Request setup
  const [request, response, promptAsync] = Google.useAuthRequest({
    expoClientId: googleAuthConfig.expoClientId,
    iosClientId: googleAuthConfig.iosClientId,
    androidClientId: googleAuthConfig.androidClientId,
    webClientId: googleAuthConfig.webClientId,
    redirectUri: googleAuthConfig.redirectUri,
    scopes: GOOGLE_SCOPES,
  });

  // Facebook Auth Request setup (feature 043)
  const facebookAppId = getFacebookAppId();
  const [fbRequest, fbResponse, fbPromptAsync] = Facebook.useAuthRequest({
    clientId: facebookAppId || FACEBOOK_PLACEHOLDER_APP_ID,
    scopes: FACEBOOK_SCOPES,
    // Ask again for a permission (email) the person declined earlier.
    extraParams: { auth_type: 'rerequest' },
  });

  useEffect(() => {
    handleFacebookAuthResponse();
  }, [fbResponse]);

  const handleFacebookAuthResponse = async () => {
    if (!fbResponse) return;
    if (fbResponse.type === 'success') {
      const token = fbResponse.authentication?.accessToken || fbResponse.params?.access_token;
      setIsFacebookLoading(true);
      setError('');
      setNotice('');
      try {
        const result = await loginWithFacebook(token);
        notifyIfDeletionCancelled(result);
      } catch (err) {
        const message = facebookFailureMessage(err);
        if (message === FACEBOOK_MESSAGES.notAvailable) setNotice(message);
        else setError(message);
      } finally {
        setIsFacebookLoading(false);
      }
    } else if (
      fbResponse.type === 'cancel' ||
      fbResponse.type === 'dismiss' ||
      (fbResponse.type === 'error' &&
        (fbResponse.params?.error === 'access_denied' || fbResponse.error?.code === 'access_denied'))
    ) {
      // Cancelled at Facebook: nothing is sent, no alarm, just a short line (FR-006).
      setIsFacebookLoading(false);
      setError('');
      setNotice(FACEBOOK_MESSAGES.cancelled);
    } else {
      setIsFacebookLoading(false);
      setError(FACEBOOK_MESSAGES.didNotWork);
    }
  };
  // After Google's window closes with a code, the hook exchanges it for a token and then updates
  // `response`. If that exchange fails, `response` never changes, so this timer ends the wait.
  const exchangeTimer = useRef(null);
  const clearExchangeTimer = () => {
    if (exchangeTimer.current) {
      clearTimeout(exchangeTimer.current);
      exchangeTimer.current = null;
    }
  };
  useEffect(() => clearExchangeTimer, []);

  // Handle Google auth response
  useEffect(() => {
    handleGoogleAuthResponse();
  }, [response]);

  const handleGoogleAuthResponse = async () => {
    if (response) clearExchangeTimer();
    if (response?.type === 'success') {
      setIsGoogleLoading(true);
      setError('');
      
      try {
        const { authentication } = response;
        
        if (authentication?.accessToken) {
          // Send the access token to our backend
          const result = await loginWithGoogle(authentication.accessToken);
          notifyIfDeletionCancelled(result);
        } else {
          throw new Error('No access token received from Google');
        }
      } catch (err) {
        // Never show the error's own text: it can be the server's or a library's developer message.
        console.error('Google login error:', err?.message);
        setError(googleFailureMessage(err));
      } finally {
        setIsGoogleLoading(false);
      }
    } else if (response?.type === 'error') {
      console.error('Google auth error:', response.error?.message);
      // Declining consent is a cancel, not a failure.
      const declined = response.params?.error === 'access_denied' || response.error?.code === 'access_denied';
      setError(declined ? GOOGLE_CANCELLED : GOOGLE_DID_NOT_WORK);
      setIsGoogleLoading(false);
    } else if (response?.type === 'dismiss' || response?.type === 'cancel') {
      setError(GOOGLE_CANCELLED);
      setIsGoogleLoading(false);
    }
  };

  // Cross-platform alert that works on web too.
  // 074 T055a fix round 2 (lower-severity item a, applied here too for consistency): on Android,
  // Alert.alert is dismissible by tapping outside or the hardware back button unless told
  // otherwise, which calls no button's onPress at all. Nothing here currently chains an action
  // off this alert's own dismissal, so that gap is not load-bearing today -- but `{ cancelable:
  // false }` costs nothing and keeps the notice from being swiped away unread before anyone
  // relies on its dismissal firing something.
  const showAlert = (title, message) => {
    if (Platform.OS === 'web') {
      window.alert(`${title}\n\n${message}`);
    } else {
      Alert.alert(title, message, undefined, { cancelable: false });
    }
  };

  // Feature 042: a sign-in during the 14 days cancels the deletion and the server says so.
  // An alert, not an inline banner: this screen is replaced the moment sign-in succeeds.
  const notifyIfDeletionCancelled = (result) => {
    if (result?.deletionCancelled === true) {
      showAlert('Your account deletion was cancelled', 'Everything is back as it was.');
    }
  };

  const handleGoogleLogin = async () => {
    // Not set up in this build: say so plainly. No instructions, no spinner.
    if (!isGoogleOAuthConfigured()) {
      setError(GOOGLE_NOT_AVAILABLE);
      return;
    }

    // Check if request is ready
    if (!request) {
      setError('Google Sign In is initializing. Please try again.');
      return;
    }

    // Offline: say so now. Google's own window would only show a browser error page.
    // An unknown state or a failing check never blocks sign-in.
    // Not on web: the pop-up must open synchronously inside the click or browsers block it.
    if (Platform.OS !== 'web') {
      try {
        const net = await NetInfo.fetch();
        if (net?.isConnected === false) {
          setError(GOOGLE_OFFLINE);
          return;
        }
      } catch (err) {
        // carry on
      }
    }

    setError('');
    setNotice('');
    setIsGoogleLoading(true);
    
    try {
      const result = await promptAsync();
      if (result?.type !== 'success') {
        // The response effect sets the message; make sure the button is never left stuck.
        setIsGoogleLoading(false);
      } else {
        clearExchangeTimer();
        exchangeTimer.current = setTimeout(() => {
          exchangeTimer.current = null;
          setError(GOOGLE_DID_NOT_WORK);
          setIsGoogleLoading(false);
        }, GOOGLE_EXCHANGE_TIMEOUT_MS);
      }
    } catch (err) {
      console.error('Google prompt error:', err?.message);
      setError(googleFailureMessage(err));
      setIsGoogleLoading(false);
    }
  };

  const handleEmailAuth = async () => {
    // Trimmed before anything looks at it. iOS appends a space after an autocomplete or
    // autofill suggestion, and the server validates the address strictly -- so a login
    // that looked exactly right was rejected as a malformed request rather than a wrong
    // password, and the message said neither. The password is deliberately not trimmed:
    // leading and trailing spaces are legitimate characters in one.
    const cleanEmail = email.trim();
    const cleanName = name.trim();

    if (!cleanEmail || !password) {
      setError('Please fill in all fields');
      return;
    }

    // Checked here so a malformed address is named as one. The server answers a bad
    // address with 400 "One or more validation errors occurred", which is
    // indistinguishable on screen from a rejected password -- and sends people off to
    // reset a password that was never wrong.
    //
    // The value in state is not always what the field appears to show: an autofilled or
    // partially-committed entry can leave a fragment behind, and a fragment without an @
    // fails validation while the field still looks correct. So this reports the value it
    // is actually about to send.
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      console.warn(
        `[LoginScreen] Email failed local validation: ${cleanEmail.length} chars, ` +
        `has @: ${cleanEmail.includes('@')}, has dot after @: ${/@[^\s@]*\./.test(cleanEmail)}`
      );
      setError(
        `That does not look like a complete email address (“${cleanEmail}”). ` +
        `Clear the field and type it again rather than using a suggestion.`
      );
      return;
    }

    if (isSignUp && !cleanName) {
      setError('Please enter your name');
      return;
    }

    setIsLoading(true);
    setError('');
    setNotice('');

    try {
      if (isSignUp) {
        await register(cleanEmail, password, cleanName);
      } else {
        const result = await login(cleanEmail, password);
        // FR-003: a correct password on a two-step account is a challenge, not a session --
        // show the code step in this screen's place rather than treating it as either a
        // success or a failure. `notifyIfDeletionCancelled` only looks at `deletionCancelled`,
        // which a challenge response never carries, so it is skipped here deliberately.
        if (result?.twoStepRequired) {
          setChallenge(result.challenge);
          return;
        }
        notifyIfDeletionCancelled(result);
      }
    } catch (err) {
      setError(err.message || (isSignUp ? 'Registration failed' : 'Login failed'));
    } finally {
      setIsLoading(false);
    }
  };

  const handleAppleLogin = async () => {
    // Apple Sign In will be implemented later
    // Requires expo-apple-authentication package
    showAlert(
      'Apple Sign In',
      'Apple Sign In is coming soon. Please use email/password or Google Sign In for now.'
    );
  };

  const handleFacebookLogin = async () => {
    setError('');
    // No app id in this build: the button still shows, and says so plainly (FR-008).
    if (!facebookAppId) {
      setNotice(FACEBOOK_MESSAGES.notAvailable);
      return;
    }
    if (!fbRequest) {
      setNotice('Facebook sign-in is getting ready. Please try again.');
      return;
    }
    setNotice('');
    setIsFacebookLoading(true);
    try {
      await fbPromptAsync();
    } catch {
      setError(FACEBOOK_MESSAGES.didNotWork);
      setIsFacebookLoading(false);
    }
  };

  // 074 (T055, US2, fix round 1): the code step takes over the whole screen while a challenge is
  // outstanding -- an early return, not a conditional inside the form below, so none of the
  // password form's own state (isSignUp, forgotVisible, etc.) has to account for it. A successful
  // second step flips `isAuthenticated` (via `loginSecondStep`'s own `saveAuth` call), which is
  // what actually swaps the navigator's stack over to `MainTabs` -- verified against
  // `AuthContext.js`'s `saveAuth`, which calls `setIsAuthenticated(true)` synchronously with the
  // rest of the session state. `onSuccess` and `onBack` both clear the local challenge as well, as
  // a defensive reset for this screen's own state rather than reliance on the unmount.
  if (challenge) {
    return (
      <SecondStepSignInScreen
        challenge={challenge}
        onSuccess={() => setChallenge(null)}
        onBack={() => setChallenge(null)}
      />
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboardView}
      >
        <ScrollView 
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* Logo */}
          <View style={styles.logoContainer}>
            <View style={styles.logoIcon}>
              <Text style={styles.logoEmoji}>👣</Text>
            </View>
            <Text style={styles.logoText}>Journal</Text>
          </View>

          {/* Title */}
          <Text style={styles.title}>
            {isSignUp ? 'Create an account' : 'Welcome back'}
          </Text>

          {/* FR-012 / US5 AS-3 (review fix, Important 7): why a fresh sign-in is being asked
              for every time. Shown on both sides of this screen -- same phone, same
              consequence. */}
          {protectedStorageUnavailable === true && (
            <Text testID="sign-in-not-kept-notice" style={styles.signInNotKeptNotice}>
              {SIGN_IN_NOT_KEPT_NOTICE}
            </Text>
          )}

          {/* Name Input (Sign Up only) */}
          {isSignUp && (
            <View style={styles.inputContainer}>
              <TextInput
                style={styles.input}
                placeholder="Name"
                placeholderTextColor={palette.textFaint}
                value={name}
                onChangeText={setName}
                autoCapitalize="words"
              />
            </View>
          )}

          {/* Email Input */}
          <View style={styles.inputContainer}>
            <TextInput
              style={styles.input}
              placeholder="Email"
              placeholderTextColor={palette.textFaint}
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
            />
          </View>

          {/* Password Input */}
          <View style={styles.inputContainer}>
            <TextInput
              style={styles.input}
              placeholder="Password"
              placeholderTextColor={palette.textFaint}
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPassword}
              autoCapitalize="none"
            />
            <TouchableOpacity 
              style={styles.passwordToggle}
              onPress={() => setShowPassword(!showPassword)}
            >
              <Ionicons 
                name={showPassword ? 'eye' : 'eye-off'} 
                size={22} 
                color={palette.textFaint}
              />
            </TouchableOpacity>
          </View>

          {/* Error Message */}
          {error ? (
            <Text style={styles.errorText}>{error}</Text>
          ) : null}
          {notice ? (
            <Text style={styles.noticeText}>{notice}</Text>
          ) : null}

          {/* Submit Button */}
          <TouchableOpacity 
            style={[styles.submitButton, isLoading && styles.submitButtonDisabled]}
            onPress={handleEmailAuth}
            disabled={isLoading}
          >
            {isLoading ? (
              <ActivityIndicator color={palette.onPrimary} />
            ) : (
              <Text style={styles.submitButtonText}>
                {isSignUp ? 'Create Account' : 'Log In'}
              </Text>
            )}
          </TouchableOpacity>

          {/* Feature 042 (FR-031, question 042-Q1 item 6): the same agreement as the web's sign-up,
              opening the published pages. Sign-up only. */}
          {isSignUp && (
            <Text style={styles.termsText}>
              By signing up you agree to the{' '}
              <Text
                style={styles.termsLink}
                accessibilityRole="link"
                onPress={() => Linking.openURL(termsUrl()).catch(() => {})}
              >Terms of Use</Text>
              {' & '}
              <Text
                style={styles.termsLink}
                accessibilityRole="link"
                onPress={() => Linking.openURL(privacyPolicyUrl()).catch(() => {})}
              >Data & Privacy Policy</Text>
            </Text>
          )}

          {/* Forgot password -- sign-in only. There was no way to reset a password on a
              phone at all, though the endpoints have been declared in the config the
              whole time. */}
          {!isSignUp && (
            <TouchableOpacity
              style={styles.forgotContainer}
              onPress={() => { setError(''); setForgotVisible(true); }}
            >
              <Text style={styles.forgotText}>Forgot password?</Text>
            </TouchableOpacity>
          )}

          {/* Toggle Sign Up / Log In */}
          <TouchableOpacity 
            style={styles.toggleContainer}
            onPress={() => {
              setIsSignUp(!isSignUp);
              setError('');
              setNotice('');
            }}
          >
            <Text style={styles.toggleText}>
              {isSignUp ? 'Already have an account? ' : "Don't have an account? "}
              <Text style={styles.toggleLink}>
                {isSignUp ? 'Log in' : 'Sign up'}
              </Text>
            </Text>
          </TouchableOpacity>

          {/* Divider */}
          <View style={styles.divider}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>Or</Text>
            <View style={styles.dividerLine} />
          </View>

          {/* Social Login Buttons */}
          <TouchableOpacity 
            style={styles.socialButton}
            onPress={handleAppleLogin}
          >
            <Ionicons name="logo-apple" size={22} color={palette.textStrong} style={styles.socialIcon} />
            <Text style={styles.socialButtonText}>Continue with Apple</Text>
          </TouchableOpacity>

          <TouchableOpacity 
            style={[styles.socialButton, isGoogleLoading && styles.socialButtonDisabled]}
            onPress={handleGoogleLogin}
            disabled={isLoading || isGoogleLoading}
          >
            {isGoogleLoading ? (
              <ActivityIndicator color={palette.googleBlue} style={styles.socialIcon} />
            ) : (
              <View style={styles.googleIconContainer}>
                <Text style={styles.googleIcon}>G</Text>
              </View>
            )}
            <Text style={styles.socialButtonText}>
              {isGoogleLoading ? 'Signing in...' : 'Continue with Google'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity 
            style={[styles.socialButton, isFacebookLoading && styles.socialButtonDisabled]}
            onPress={handleFacebookLogin}
            disabled={isLoading || isFacebookLoading}
          >
            {isFacebookLoading ? (
              <ActivityIndicator color={palette.facebookBlue} style={styles.socialIcon} />
            ) : (
              <Ionicons name="logo-facebook" size={22} color={palette.facebookBlue} style={styles.socialIcon} />
            )}
            <Text style={styles.socialButtonText}>
              {isFacebookLoading ? 'Signing in...' : 'Continue with Facebook'}
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>

      <ForgotPasswordModal
        visible={forgotVisible}
        initialEmail={email}
        onClose={() => setForgotVisible(false)}
        // 074 T055a fix round 2: a successful reset now signs the person in automatically
        // (FR-019), so there is no "type your new password here" to send anyone back to any
        // more -- `onDone` no longer receives an email to refill the sign-in form with. It is
        // called with the finished result/session instead (the same shape `login`'s own result
        // has), and its only job now is this screen's own `notifyIfDeletionCancelled` -- the
        // exact function the direct sign-in paths above already use, not a second copy of it.
        // The modal calls its own `close()` (which fires `onClose` above, hiding this Modal)
        // immediately before calling `onDone`, synchronously and in that order -- the same
        // ordering `handleEmailAuth` above already relies on for this same notice (saveAuth
        // flips isAuthenticated, then notifyIfDeletionCancelled runs synchronously right after)
        // -- so the alert this raises survives this screen's own impending unmount exactly as
        // reliably as it already does for a direct sign-in. See `ForgotPasswordModal.js`'s own
        // header comment for why the notice cannot be raised from inside the modal itself.
        onDone={(result) => notifyIfDeletionCancelled(result)}
      />
    </SafeAreaView>
  );
}

const useStyles = makeStyles((p) => ({
  container: {
    flex: 1,
    backgroundColor: p.surface,
  },
  keyboardView: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingTop: 40,
    paddingBottom: 40,
  },
  logoContainer: {
    alignItems: 'center',
    marginBottom: 32,
  },
  logoIcon: {
    marginBottom: 8,
  },
  logoEmoji: {
    fontSize: 48,
  },
  logoText: {
    fontSize: 24,
    fontWeight: '600',
    color: p.text,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: p.textStrong,
    textAlign: 'center',
    marginBottom: 32,
  },
  // FR-012 / US5 AS-3 (review fix, Important 7): a quiet notice, not an error -- nothing has
  // gone wrong with this sign-in attempt.
  //
  // `p.textSecondary` (`#666666` on White) rather than `p.textMuted` (`#8e8e93`): 059's
  // "White is unchanged, file by file" guard (`whiteUnchanged.test.js`) pins the exact set of
  // colours each file draws on the White look against its release/1.0 baseline, and this screen's
  // baseline already contains `#666666` and not `#8e8e93` -- so `textMuted` would have been a
  // real change to White for the sake of one new line, caught by that guard. It is also the
  // better choice on its own merits: this is a sentence a person has to read, not a hint.
  signInNotKeptNotice: {
    fontSize: 14,
    color: p.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
    marginTop: -16,
    marginBottom: 24,
  },
  inputContainer: {
    marginBottom: 16,
    position: 'relative',
  },
  input: {
    height: 56,
    borderWidth: 1,
    borderColor: p.lineGrey,
    borderRadius: 12,
    paddingHorizontal: 16,
    fontSize: 16,
    color: p.text,
    backgroundColor: p.surface,
  },
  passwordToggle: {
    position: 'absolute',
    right: 16,
    top: 17,
  },
  errorText: {
    color: p.dangerLogin,
    fontSize: 14,
    marginBottom: 16,
    textAlign: 'center',
  },
  noticeText: {
    color: p.textSecondary,
    fontSize: 14,
    marginBottom: 16,
    textAlign: 'center',
  },
  submitButton: {
    height: 56,
    backgroundColor: p.brandFill,
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 8,
  },
  submitButtonDisabled: {
    opacity: 0.7,
  },
  submitButtonText: {
    color: p.onPrimary,
    fontSize: 18,
    fontWeight: '600',
  },
  forgotContainer: { alignItems: 'center', marginTop: 14 },
  termsText: { color: p.textSecondary, fontSize: 13, textAlign: 'center', marginTop: 14, lineHeight: 18 },
  termsLink: { color: p.primaryText, fontWeight: '600' },
  forgotText: { color: p.primaryText, fontSize: 14 },
  toggleContainer: {
    marginTop: 20,
    alignItems: 'center',
  },
  toggleText: {
    fontSize: 15,
    color: p.textSecondary,
  },
  toggleLink: {
    color: p.brand,
    fontWeight: '600',
  },
  divider: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 28,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: p.lineGrey,
  },
  dividerText: {
    marginHorizontal: 16,
    fontSize: 14,
    color: p.textFaint,
  },
  socialButton: {
    height: 56,
    borderWidth: 1,
    borderColor: p.lineGrey,
    borderRadius: 12,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
    backgroundColor: p.surface,
  },
  socialButtonDisabled: {
    opacity: 0.7,
  },
  socialIcon: {
    marginRight: 12,
  },
  googleIconContainer: {
    width: 22,
    height: 22,
    marginRight: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  googleIcon: {
    fontSize: 18,
    fontWeight: 'bold',
    color: p.googleBlue,
  },
  socialButtonText: {
    fontSize: 16,
    fontWeight: '500',
    color: p.text,
  },
}));
