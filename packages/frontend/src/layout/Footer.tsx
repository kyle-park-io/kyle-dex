import { type Component, type JSX } from 'solid-js';
import { createSignal, onMount } from 'solid-js';
import { Container, Row, Col } from 'solid-bootstrap';
import axios from 'axios';
import { globalState } from '../global/constants';

// css
import './Footer.css';

const Footer: Component = (): JSX.Element => {
  const ingressURL = globalState.ingress_reverse_proxy_url;
  // null until the counter answers with a number. A failed or non-numeric
  // answer is not "0 online", so the footer says the count is unavailable.
  const [onlineCount, setOnlineCount] = createSignal<number | null>(null);
  const [onlineFailed, setOnlineFailed] = createSignal(false);

  onMount(() => {
    async function fetchVisitors(): Promise<void> {
      try {
        const res = await axios.get(`${ingressURL}/redis-tcp/real`);
        const count = Number(res.data);
        if (typeof res.data === 'string' && res.data.trim() === '') {
          throw new Error('empty visitor count');
        }
        if (!Number.isFinite(count)) {
          throw new Error('visitor count is not a number');
        }
        setOnlineCount(count);
      } catch (err) {
        console.log('Failed to fetch online count');
        setOnlineFailed(true);
      }
    }
    void fetchVisitors();
  });

  const handleTelegramClick = (): void => {
    window.open('https://t.me/kyleparkio');
  };

  return (
    <>
      <Container fluid class="tw-h-full">
        <Row class="tw-items-center tw-h-full">
          {/* Below 576 px the right column takes the width it needs and the
              copyright gets the rest, so the two cannot overlap. */}
          <Col
            lg={6}
            md={6}
            sm={6}
            xs={true}
            class="tw-flex tw-items-center tw-justify-start tw-h-full tw-pl-4"
          >
            <footer class="footer-copyright">
              <span>© 2025 kyle-park-io.</span>{' '}
              <span class="footer-rights">All rights reserved.</span>
            </footer>
          </Col>
          <Col
            lg={6}
            md={6}
            sm={6}
            xs="auto"
            class="tw-flex tw-justify-end tw-items-center tw-h-full tw-gap-4 tw-pr-4"
          >
            {/* Online Status */}
            {onlineFailed() ? (
              <div
                class="footer-online-status"
                title="The visitor counter did not answer. Reload the page to try again."
              >
                <span class="online-label online-unavailable">
                  ONLINE COUNT UNAVAILABLE
                </span>
              </div>
            ) : (
              onlineCount() !== null && (
                <div class="footer-online-status">
                  <span class="online-dot"></span>
                  <span class="online-count">{onlineCount()}</span>
                  <span class="online-label">ONLINE</span>
                </div>
              )
            )}
            <a
              href="https://t.me/kyleparkio"
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => {
                e.preventDefault();
                handleTelegramClick();
              }}
              class="telegram-link"
              title="@kyleparkio on Telegram"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="currentColor"
                class="telegram-icon"
              >
                <path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z"/>
              </svg>
              <span>@kyleparkio</span>
            </a>
          </Col>
        </Row>
      </Container>
    </>
  );
};

export default Footer;
