import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Google from 'expo-auth-session/providers/google';
import * as WebBrowser from 'expo-web-browser';
import NetInfo from '@react-native-community/netinfo';
import { useAuth } from '../context/AuthContext';
import { googleAuthConfig, isGoogleOAuthConfigured, GOOGLE_SCOPES } from '../config/oauth.config';
import {
  GOOGLE_NOT_AVAILABLE,
  GOOGLE_CANCELLED,
  GOOGLE_DID_NOT_WORK,
  GOOGLE_OFFLINE,
  googleFailureMessage,
} from './googleSignInMessages';
import ForgotPasswordModal from '../components/auth/ForgotPasswordModal';

// Complete auth session for web browser redirect
WebBrowser.maybeCompleteAuthSession();

const GOOGLE_EXCHANGE_TIMEOUT_MS = 30000;

export default function LoginScreen() {
  const [isSignUp, setIsSignUp] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [forgotVisible, setForgotVisible] = useState(false);
  const [error, setError] = useState('');

  const { login, register, loginWithGoogle, loginWithApple, loginWithFacebook } = useAuth();

  // Google Auth Request setup
  const [request, response, promptAsync] = Google.useAuthRequest({
    expoClientId: googleAuthConfig.expoClientId,
    iosClientId: googleAuthConfig.iosClientId,
    androidClientId: googleAuthConfig.androidClientId,
    webClientId: googleAuthConfig.webClientId,
    scopes: GOOGLE_SCOPES,
  });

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

  // Cross-platform alert that works on web too
  const showAlert = (title, message) => {
    if (Platform.OS === 'web') {
      window.alert(`${title}\n\n${message}`);
    } else {
      Alert.alert(title, message);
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

    try {
      if (isSignUp) {
        await register(cleanEmail, password, cleanName);
      } else {
        const result = await login(cleanEmail, password);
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
    // Facebook Sign In will be implemented later
    // Requires expo-facebook package
    showAlert(
      'Facebook Sign In',
      'Facebook Sign In is coming soon. Please use email/password or Google Sign In for now.'
    );
  };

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

          {/* Name Input (Sign Up only) */}
          {isSignUp && (
            <View style={styles.inputContainer}>
              <TextInput
                style={styles.input}
                placeholder="Name"
                placeholderTextColor="#999"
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
              placeholderTextColor="#999"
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
              placeholderTextColor="#999"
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
                color="#999" 
              />
            </TouchableOpacity>
          </View>

          {/* Error Message */}
          {error ? (
            <Text style={styles.errorText}>{error}</Text>
          ) : null}

          {/* Submit Button */}
          <TouchableOpacity 
            style={[styles.submitButton, isLoading && styles.submitButtonDisabled]}
            onPress={handleEmailAuth}
            disabled={isLoading}
          >
            {isLoading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.submitButtonText}>
                {isSignUp ? 'Create Account' : 'Log In'}
              </Text>
            )}
          </TouchableOpacity>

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
            <Ionicons name="logo-apple" size={22} color="#000" style={styles.socialIcon} />
            <Text style={styles.socialButtonText}>Continue with Apple</Text>
          </TouchableOpacity>

          <TouchableOpacity 
            style={[styles.socialButton, isGoogleLoading && styles.socialButtonDisabled]}
            onPress={handleGoogleLogin}
            disabled={isLoading || isGoogleLoading}
          >
            {isGoogleLoading ? (
              <ActivityIndicator color="#4285F4" style={styles.socialIcon} />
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
            style={styles.socialButton}
            onPress={handleFacebookLogin}
          >
            <Ionicons name="logo-facebook" size={22} color="#1877F2" style={styles.socialIcon} />
            <Text style={styles.socialButtonText}>Continue with Facebook</Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>

      <ForgotPasswordModal
        visible={forgotVisible}
        initialEmail={email}
        onClose={() => setForgotVisible(false)}
        onDone={(resetEmail) => {
          // Drop them back on the sign-in form with the email filled and the password
          // cleared, which is exactly where they need to be next.
          setEmail(resetEmail);
          setPassword('');
          setIsSignUp(false);
          setError('Password set. Sign in with your new password.');
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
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
    color: '#333',
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#000',
    textAlign: 'center',
    marginBottom: 32,
  },
  inputContainer: {
    marginBottom: 16,
    position: 'relative',
  },
  input: {
    height: 56,
    borderWidth: 1,
    borderColor: '#E0E0E0',
    borderRadius: 12,
    paddingHorizontal: 16,
    fontSize: 16,
    color: '#333',
    backgroundColor: '#fff',
  },
  passwordToggle: {
    position: 'absolute',
    right: 16,
    top: 17,
  },
  errorText: {
    color: '#E53935',
    fontSize: 14,
    marginBottom: 16,
    textAlign: 'center',
  },
  submitButton: {
    height: 56,
    backgroundColor: '#2B7DE9',
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 8,
  },
  submitButtonDisabled: {
    opacity: 0.7,
  },
  submitButtonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '600',
  },
  forgotContainer: { alignItems: 'center', marginTop: 14 },
  forgotText: { color: '#4361EE', fontSize: 14 },
  toggleContainer: {
    marginTop: 20,
    alignItems: 'center',
  },
  toggleText: {
    fontSize: 15,
    color: '#666',
  },
  toggleLink: {
    color: '#2B7DE9',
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
    backgroundColor: '#E0E0E0',
  },
  dividerText: {
    marginHorizontal: 16,
    fontSize: 14,
    color: '#999',
  },
  socialButton: {
    height: 56,
    borderWidth: 1,
    borderColor: '#E0E0E0',
    borderRadius: 12,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
    backgroundColor: '#fff',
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
    color: '#4285F4',
  },
  socialButtonText: {
    fontSize: 16,
    fontWeight: '500',
    color: '#333',
  },
});
