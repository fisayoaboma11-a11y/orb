import Navigation from "./navigation";
import ScrollReveal from "./scroll-reveal";

export default function Home() {
  return (
    <>
      <ScrollReveal />
      <a className="skip-link" href="#main">Skip to content</a>
      <Navigation />

      <main id="main">
        <section className="hero" aria-labelledby="hero-title">
          <div className="hero-inner">
            <div className="hero-copy">
              <p className="eyebrow"><span className="eyebrow-dot" /> Mission-ready money management</p>
              <h1 id="hero-title">Stay ready for <span>what’s next.</span></h1>
              <p className="hero-description">
                Everyday money tools, organized in one clear command center. Keep spending on target,
                build toward your goals, and plan your next move with confidence.
              </p>
              <div className="hero-actions">
                <a className="button button-dark" href="/login">
                  View the mission brief
                  <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10h11m-4-4 4 4-4 4" /></svg>
                </a>
                <a className="text-link" href="#everyday">Explore Orbit</a>
              </div>
              <div className="hero-note">
                <span className="note-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24"><path d="m5 12 4 4L19 6" /></svg>
                </span>
                <span>Clear intel. No financial jargon.</span>
              </div>
            </div>

            <div className="hero-art">
              <div className="home-preview-phone">
                <div className="home-preview-screen">
                  <div className="home-preview-device-status" aria-hidden="true">
                    <span>9:41</span>
                    <span className="home-preview-status-icons">
                      <svg viewBox="0 0 20 18"><path d="M2 16h2v-3H2zm4 0h2V9H6zm4 0h2V5h-2zm4 0h2V2h-2z" /></svg>
                      <svg viewBox="0 0 24 18"><path d="M2 6a15 15 0 0 1 20 0M5.5 10a10 10 0 0 1 13 0m-9.5 4a5 5 0 0 1 6 0M12 17h.01" /></svg>
                      <svg viewBox="0 0 24 18"><rect x="2" y="4" width="18" height="10" rx="2" /><path d="M22 7v4" /><rect x="4" y="6" width="13" height="6" rx="1" /></svg>
                    </span>
                  </div>
                  <div className="home-preview-island" aria-hidden="true" />
                  <section className="home-dashboard-preview" aria-label="Orbit account overview preview">
                <header className="home-preview-topbar">
                  <span className="home-preview-avatar">D</span>
                  <p>Welcome back, <b>Delsi</b></p>
                  <span className="home-preview-tool" aria-hidden="true">
                    <svg viewBox="0 0 24 24"><path d="M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5 8.5 8.5 0 1 0 20.5 14.2Z" /></svg>
                  </span>
                  <span className="home-preview-tool" aria-hidden="true">
                    <svg viewBox="0 0 24 24"><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12h4" /></svg>
                  </span>
                </header>

                <div className="home-preview-content">
                  <section className="home-preview-total" aria-label="Total across two accounts: 2,676 dollars">
                    <div className="home-preview-total-heading">
                      <span className="home-preview-brand"><span className="brand-mini-mark" /> Orbit overview</span>
                      <span className="home-preview-unit">USD <i /> 2 accounts</span>
                    </div>
                    <p>Total across your accounts</p>
                    <div className="home-preview-amount">
                      <strong>$2,676.00</strong>
                      <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z" /><circle cx="12" cy="12" r="2.5" /></svg>
                    </div>
                    <span className="home-preview-caption">A little more room for what’s next.</span>
                    <div className="home-preview-breakdown">
                      <span><i className="home-preview-checking-dot" />Checking<b>$2,542.00</b></span>
                      <span><i className="home-preview-savings-dot" />Savings<b>$134.00</b></span>
                    </div>
                    <span className="home-preview-orbit" aria-hidden="true" />
                  </section>

                  <section className="home-preview-accounts" aria-labelledby="home-preview-accounts-title">
                    <div className="home-preview-section-heading">
                      <div><p>Your accounts</p><h2 id="home-preview-accounts-title">Money, in its place</h2></div>
                      <span>All accounts <b aria-hidden="true">›</b></span>
                    </div>
                    <div className="home-preview-account-row">
                      <span className="home-preview-account-icon checking"><svg viewBox="0 0 24 24"><path d="m3 9 9-5 9 5M4 20h16M6 10v7m4-7v7m4-7v7m4-7v7" /></svg></span>
                      <span className="home-preview-account-name"><b>Everyday checking</b><small>Checking · •••• 2048</small></span>
                      <strong>$2,542.00</strong><span className="home-preview-chevron">›</span>
                    </div>
                    <div className="home-preview-account-row">
                      <span className="home-preview-account-icon savings"><svg viewBox="0 0 24 24"><path d="M3 9h18l-2-5H5L3 9Zm1 0v11h16V9M8 12v5m4-5v5m4-5v5" /></svg></span>
                      <span className="home-preview-account-name"><b>Orbit savings</b><small>Savings · •••• 7302</small></span>
                      <strong>$134.00</strong><span className="home-preview-chevron">›</span>
                    </div>
                  </section>

                    <section className="home-preview-shortcuts" aria-labelledby="home-preview-shortcuts-title">
                      <div className="home-preview-section-heading">
                        <div><p>Orbit shortcuts</p><h2 id="home-preview-shortcuts-title">Everyday moves</h2></div>
                      </div>
                      <div className="home-preview-shortcut-grid">
                        <span><i className="send"><svg viewBox="0 0 24 24"><path d="m22 2-7 20-4-9-9-4 20-7ZM22 2 11 13" /></svg></i>Send money</span>
                        <span><i className="receive"><svg viewBox="0 0 24 24"><path d="M12 3v18m-7-7 7 7 7-7" /></svg></i>Receive</span>
                        <span><i className="convert"><svg viewBox="0 0 24 24"><path d="M7 7h14m-4-4 4 4-4 4M17 17H3m4-4-4 4 4 4" /></svg></i>Convert</span>
                      </div>
                    </section>
                  </div>

                  <nav className="home-preview-nav" aria-label="Dashboard navigation preview">
                    <span className="active"><svg viewBox="0 0 24 24"><path d="m3 10 9-7 9 7M5 9v11h14V9m-9 11v-6h4v6" /></svg>Home</span>
                    <span><svg viewBox="0 0 24 24"><path d="m3 9 9-5 9 5M4 20h16M6 10v7m4-7v7m4-7v7m4-7v7" /></svg>Accounts</span>
                    <span><svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 10h18m-14 5h4" /></svg>Cards</span>
                    <span><svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="3.5" /><path d="M5 20a7 7 0 0 1 14 0" /></svg>Profile</span>
                  </nav>
                </section>
              </div>
            </div>
            <div className="home-preview-float home-preview-notification" aria-label="Notification: Payday deposit received, 1,240 dollars">
              <span className="home-preview-float-icon notification" aria-hidden="true">
                <svg viewBox="0 0 24 24"><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12h4" /></svg>
              </span>
              <span className="home-preview-float-copy"><b>Payday confirmed</b><strong>Payday deposit</strong><small>Deposit received · +$1,240</small></span>
              <span className="home-preview-float-check" aria-hidden="true">✓</span>
            </div>
            <div className="home-preview-float home-preview-transaction-float" aria-label="Recent card purchase at Base Commissary for 214 dollars and 68 cents">
              <span className="home-preview-float-icon transaction" aria-hidden="true">
                <svg viewBox="0 0 24 24"><path d="M4 8h16l-1 12H5L4 8Zm4 0a4 4 0 0 1 8 0M8 12h.01M16 12h.01" /></svg>
              </span>
              <span className="home-preview-float-copy"><b>Latest activity</b><strong>Base Commissary</strong><small>Card purchase · −$214.68</small></span>
            </div>
            <div className="home-preview-float home-preview-balance-float" aria-label="Available balance: 2,542 dollars, up 4.8 percent this month">
              <span className="home-preview-float-icon balance" aria-hidden="true">
                <svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 10h18m-14 5h4" /></svg>
              </span>
              <span className="home-preview-float-copy"><b>Available balance</b><strong>$2,542.00</strong><small><i>↗ 4.8%</i> this month</small></span>
            </div>
            <div className="home-preview-float home-preview-savings-float" aria-label="Savings goal: A little getaway, 82 percent complete">
              <span className="home-preview-float-icon savings" aria-hidden="true">
                <svg viewBox="0 0 24 24"><path d="M4 19V5m0 14h16m-12-4 4-4 3 3 5-6" /></svg>
              </span>
              <span className="home-preview-float-copy"><b>Savings objective</b><strong>A little getaway</strong><small>82% complete · +$250 this month</small></span>
            </div>
            <div className="home-preview-float home-preview-receive-float" aria-label="Receive money: Direct deposit ready for account ending 2048">
              <span className="home-preview-float-icon receive" aria-hidden="true">
                <svg viewBox="0 0 24 24"><path d="M12 3v18m-7-7 7 7 7-7" /></svg>
              </span>
              <span className="home-preview-float-copy"><b>Receive money</b><strong>Direct deposit ready</strong><small>Checking · •••• 2048</small></span>
            </div>
          </div>
          </div>
          <div className="hero-bottom">
            <span>Take command of your money</span>
            <span className="scroll-line" aria-hidden="true" />
            <span>Scroll to explore</span>
          </div>
        </section>

        <section className="intro section-pad" id="about">
          <div className="intro-label" data-reveal="left"><span>01</span> Mission overview</div>
          <div className="intro-content" data-reveal="right">
            <p className="eyebrow">Money moves fast. Your tools should keep pace.</p>
            <h2>Less uncertainty.<br /><span>More forward movement.</span></h2>
            <p>
              Orbit brings your everyday finances together in one organized place—so you can check
              your position, keep the details in order, and focus on the objectives ahead.
            </p>
          </div>
          <div className="intro-sun" aria-hidden="true" data-reveal="scale"><span>☼</span></div>
        </section>

        <section className="product-section section-pad" id="everyday">
          <div className="section-heading">
            <div data-reveal="left">
              <p className="eyebrow">Built for life in motion</p>
              <h2>Your money,<br /><span>in formation.</span></h2>
            </div>
            <p data-reveal="right">One place to track spending, set targets, and plan your next move.</p>
          </div>

          <div className="feature-grid">
            <article className="feature-card feature-card-lilac">
              <div className="feature-art spending-art" aria-hidden="true" data-reveal="scale" />
              <div className="feature-text" data-reveal="up">
                <span className="feature-number">01 / Everyday</span>
                <h3>Keep daily spending on target.</h3>
                <p>See what’s coming in and going out without digging through the details.</p>
                <a className="arrow-link" href="#how-it-works" aria-label="Learn about everyday money tools">Explore everyday tools</a>
              </div>
            </article>

            <article className="feature-card feature-card-peach" id="save">
              <div className="feature-art savings-art" aria-hidden="true" data-reveal="scale" data-reveal-delay="1" />
              <div className="feature-text" data-reveal="up" data-reveal-delay="1">
                <span className="feature-number">02 / Savings</span>
                <h3>Every objective starts somewhere.</h3>
                <p>Set a savings goal and build toward it at a pace that works for you.</p>
                <a className="arrow-link" href="#how-it-works" aria-label="Learn about savings tools">Explore savings tools</a>
              </div>
            </article>

            <article className="feature-card feature-card-green" id="borrow">
              <div className="feature-art planning-art" aria-hidden="true" data-reveal="scale" data-reveal-delay="2" />
              <div className="feature-text" data-reveal="up" data-reveal-delay="2">
                <span className="feature-number">03 / Planning</span>
                <h3>Map out your next move.</h3>
                <p>Explore your options with clear information, built around your priorities.</p>
                <a className="arrow-link" href="#how-it-works" aria-label="Learn about planning tools">Explore planning tools</a>
              </div>
            </article>
          </div>
        </section>

        <section className="quote-section section-pad" id="how-it-works">
          <div className="quote-spark" aria-hidden="true">✳</div>
          <p className="eyebrow" data-reveal="up">A better kind of money day</p>
          <h2 data-reveal="up" data-reveal-delay="1">Small wins.<br /><span>Stronger footing.</span></h2>
          <p className="quote-copy" data-reveal="up" data-reveal-delay="2">
            Know where you stand. Identify your next step. Move forward with more confidence, one
            decision at a time.
          </p>
          <a className="button button-light" href="/login" data-reveal="up" data-reveal-delay="3">
            Get to know Orbit
            <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10h11m-4-4 4 4-4 4" /></svg>
          </a>
          <div className="quote-rings" aria-hidden="true"><i /><i /><i /></div>
        </section>

        <section className="faq-section section-pad" id="faq">
          <div className="faq-intro" data-reveal="left">
            <p className="eyebrow">Mission briefing</p>
            <h2>Let’s get<br /><span>the facts straight.</span></h2>
            <p>Answers about Orbit, account access, services, security, and support.</p>
          </div>
          <div className="faq-list">
            <details data-reveal="right">
              <summary>What is Orbit?</summary>
              <p>Orbit is a private military affiliated banking institution designed to provide secure and dependable financial services. Our platform brings account management, payments, fund transfers and financial planning together through a unified banking experience.</p>
            </details>
            <details data-reveal="right" data-reveal-delay="1">
              <summary>Is Orbit affiliated with the military?</summary>
              <p>Yes. Orbit operates with a military affiliation and maintains a service structure designed around confidentiality, accountability, discipline and financial security.</p>
            </details>
            <details data-reveal="right" data-reveal-delay="2">
              <summary>Can I open an account here?</summary>
              <p>Account registration is restricted to invited applicants. Prospective customers must receive an authorized invitation before beginning registration. All applications are subject to identity verification and account approval.</p>
            </details>
            <details data-reveal="right" data-reveal-delay="3">
              <summary>Is my money insured or protected?</summary>
              <p>The protection of customer funds is a priority. Applicable deposit protection and safeguarding arrangements depend on the banking institution responsible for holding the funds and the jurisdiction in which the account operates. Customers should refer to the relevant account terms for details.</p>
            </details>
            <details data-reveal="right" data-reveal-delay="4">
              <summary>What types of accounts are available?</summary>
              <p>Orbit provides banking facilities designed to support everyday financial activities, savings and personal money management. Available services include account balances, incoming and outgoing transfers, payment management and transaction monitoring, subject to account eligibility.</p>
            </details>
            <details data-reveal="right" data-reveal-delay="5">
              <summary>Are there account fees or minimum balances?</summary>
              <p>Account charges and minimum balance requirements depend on the account category and services used. Any applicable fees, transaction costs or account conditions are communicated through the relevant banking terms.</p>
            </details>
            <details data-reveal="right" data-reveal-delay="6">
              <summary>How can I contact customer support?</summary>
              <p>Customers can contact the Orbit support team through the designated customer service channels. Our support services are intended to assist with account enquiries, transaction concerns, account access, verification and general banking assistance.</p>
            </details>
            <details data-reveal="right" data-reveal-delay="7">
              <summary>How does Orbit protect my information?</summary>
              <p>Orbit prioritizes the confidentiality and security of customer information through controlled account access, authentication procedures, encrypted communications and security monitoring. Access to sensitive account information is restricted to authorized personnel and approved processes.</p>
            </details>
            <details data-reveal="right" data-reveal-delay="8">
              <summary>Are the balances and transactions real?</summary>
              <p>Account balances and transaction records are maintained through the banking platform's account records. Transactions are recorded according to their processing status, including pending, completed, failed or reversed payments. Account holders can review their available balances and transaction history through their account dashboard.</p>
            </details>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="footer-main">
          <div className="footer-brand-column" data-reveal="up">
            <div className="footer-brand-lockup">
              <a className="brand brand-footer" href="#" aria-label="Orbit home">
                <span className="brand-mini-mark" aria-hidden="true" />
                <span>orbit</span>
              </a>
              <span className="brand-slogan">Banking for life in motion.</span>
            </div>
            <p className="footer-brand-copy">Your money. Your mission. A clearer way to manage everyday finances.</p>
            <a className="footer-back" href="#">Back to top <span>↑</span></a>
          </div>

          <div className="footer-link-groups" data-reveal="up" data-reveal-delay="1">
            <div className="footer-link-group">
              <h2>Banking</h2>
              <a href="#everyday">Personal banking</a>
              <a href="#save">Savings</a>
              <a href="#borrow">Financial planning</a>
              <a href="/signup">Open an account</a>
            </div>
            <div className="footer-link-group">
              <h2>Help &amp; support</h2>
              <a href="#faq">Frequently asked questions</a>
              <a href="#faq">Contact &amp; enquiries</a>
              <a href="#faq">Privacy &amp; security</a>
              <a href="#faq">Accessibility</a>
            </div>
            <div className="footer-link-group">
              <h2>About Orbit</h2>
              <a href="#about">Our approach</a>
              <a href="#how-it-works">How it works</a>
              <a href="#faq">About this concept</a>
            </div>
          </div>

          <aside className="footer-location" data-reveal="scale" data-reveal-delay="2">
            <div className="footer-location-heading">
              <span className="footer-pin" aria-hidden="true">⌖</span>
              <div><span className="footer-label">Locations</span><h2>Branches &amp; ATMs</h2></div>
            </div>
            <p>Branch addresses, hours, and map details are not available.</p>
            <div className="footer-map" aria-hidden="true">
              <span className="map-route map-route-one" />
              <span className="map-route map-route-two" />
              <span className="map-route map-route-three" />
              <span className="map-marker"><i /></span>
            </div>
            <span className="map-caption">Illustrative map · no real branch locations</span>
          </aside>
        </div>

        <div className="footer-disclaimer" data-reveal="up">
          Orbit is a fictional banking concept, not a financial institution. It is not affiliated with or endorsed by any military branch or government agency. No accounts, support services, or branch locations are available.
        </div>
        <div className="footer-bottom" data-reveal="up" data-reveal-delay="1">
          <span>© 2026 Orbit concept</span>
          <div className="footer-legal">
            <a href="#faq">Privacy</a>
            <a href="#faq">Terms</a>
            <a href="#faq">Accessibility</a>
          </div>
          <span>Interface concept</span>
          <span className="footer-sun" aria-hidden="true">☼</span>
        </div>
      </footer>
    </>
  );
}
