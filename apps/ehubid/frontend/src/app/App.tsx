import React, { useEffect, useState } from 'react';
import { RouterProvider } from 'react-router-dom';
import { router } from './router';
import '../styles/global.css';
import { projectBrand } from '../config/branding';
import { EgovMark, EhubWordmark } from '../shared/components/Brand';

const App: React.FC = () => {
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [pathname, setPathname] = useState(router.state.location.pathname);

  useEffect(() => {
    const unsubscribe = router.subscribe((state) => {
      setPathname(state.location.pathname);
      setIsHelpOpen(false);
    });

    return unsubscribe;
  }, []);

  const toggleHelp = () => setIsHelpOpen(!isHelpOpen);

  const handleHelpItemClick = (path: string) => {
    router.navigate(path);
    setIsHelpOpen(false);
  };

  const isAdmin = pathname.startsWith('/admin');
  
  return (
    <div className={`app-shell ${isAdmin ? 'admin-mode' : ''}`} onClick={() => isHelpOpen && setIsHelpOpen(false)}>
      {!isAdmin && (
        <aside className="auth-side-brand" aria-hidden="true">
          <EgovMark size={176} variant="reverse" />
          <EhubWordmark />
          <p className="auth-side-tagline">Một tài khoản cho eGovAI và các phần mềm eHub.</p>
        </aside>
      )}

      <div className="auth-side-content">
        {!isAdmin && (
          <header style={{ 
            display: 'flex', 
            justifyContent: 'flex-end', 
            padding: '1.5rem',
            gap: '1.25rem',
            position: 'relative'
          }}>
            <div className="help-menu-container">
              {/* ... existing help menu svg ... */}
              <svg 
                width="20" 
                height="20" 
                viewBox="0 0 24 24" 
                fill="none" 
                stroke={isHelpOpen ? 'var(--color-primary)' : 'var(--color-text-muted)'}
                strokeWidth="2" 
                strokeLinecap="round" 
                strokeLinejoin="round" 
                style={{ cursor: 'pointer' }}
                aria-label="Trợ giúp và hỗ trợ"
                role="button"
                onClick={(e) => {
                  e.stopPropagation();
                  toggleHelp();
                }}
              >
                <circle cx="12" cy="12" r="10"></circle>
                <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"></path>
                <line x1="12" y1="17" x2="12.01" y2="17"></line>
              </svg>

              {isHelpOpen && (
                <div className="help-dropdown" onClick={(e) => e.stopPropagation()}>
                  <div className="help-dropdown-header">Trợ giúp</div>
                  <div className="help-dropdown-item" onClick={() => handleHelpItemClick('/resend-verification')}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="9 11 12 14 22 4"></polyline>
                      <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path>
                    </svg>
                    Cần gửi lại liên kết xác thực?
                  </div>
                  <div className="help-dropdown-item" onClick={() => handleHelpItemClick('/forgot-password')}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
                      <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
                    </svg>
                    Quên mật khẩu?
                  </div>
                  <div className="help-dropdown-item" onClick={() => handleHelpItemClick('/support')}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <circle cx="12" cy="12" r="10"></circle>
                      <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"></path>
                      <line x1="12" y1="17" x2="12.01" y2="17"></line>
                    </svg>
                    Hỗ trợ {projectBrand.name}
                  </div>
                </div>
              )}
            </div>
          </header>
        )}

        <main className={isAdmin ? 'admin-content-area' : 'main-content'}>
          {!isAdmin && (
            <div className="auth-form-logo"><EgovMark size={72} /></div>
          )}
          <RouterProvider router={router} />
        </main>

        {!isAdmin && (
          <footer style={{ 
            marginTop: 'auto',
            padding: '2rem', 
            textAlign: 'center', 
            fontSize: '0.8125rem', 
            color: 'var(--color-text-muted)',
            lineHeight: 1.5
          }}>
            &copy; {projectBrand.name} &middot; Tài khoản dùng chung cho các phần mềm eHub
          </footer>
        )}
      </div>
    </div>
  );
};

export default App;
