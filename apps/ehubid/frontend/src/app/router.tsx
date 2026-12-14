import { createBrowserRouter } from 'react-router-dom';
import LoginPage from '../pages/auth/LoginPage';
import ConsentPage from '../pages/auth/ConsentPage';
import RegisterPage from '../pages/auth/RegisterPage';
import VerifyEmailResultPage from '../pages/auth/VerifyEmailResultPage';
import ForgotPasswordPage from '../pages/auth/ForgotPasswordPage';
import ResetPasswordPage from '../pages/auth/ResetPasswordPage';
import AccountErrorPage from '../pages/auth/AccountErrorPage';
import PlatformSupportPage from '../pages/auth/PlatformSupportPage';

import RegistrationSuccessPage from '../pages/auth/RegistrationSuccessPage';
import ResendVerificationPage from '../pages/auth/ResendVerificationPage';
import ProfilePage from '../pages/user/ProfilePage';

export const router = createBrowserRouter([
  {
    path: '/login',
    element: <LoginPage />,
  },
  {
    path: '/oidc/consent',
    element: <ConsentPage />,
  },
  {
    path: '/register',
    element: <RegisterPage />,
  },
  {
    path: '/register/success',
    element: <RegistrationSuccessPage />,
  },
  {
    path: '/resend-verification',
    element: <ResendVerificationPage />,
  },
  {
    path: '/verify-email/result',
    element: <VerifyEmailResultPage />,
  },
  {
    path: '/forgot-password',
    element: <ForgotPasswordPage />,
  },
  {
    path: '/reset-password',
    element: <ResetPasswordPage />,
  },
  {
    path: '/account/error',
    element: <AccountErrorPage />,
  },
  {
    path: '/support',
    element: <PlatformSupportPage />,
  },
  {
    path: '/',
    element: <ProfilePage />,
  },
]);
