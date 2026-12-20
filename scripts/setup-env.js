const { randomBytes } = require('node:crypto');
const { readFileSync, writeFileSync } = require('node:fs');
const { resolve } = require('node:path');

const secret = (bytes = 24) => randomBytes(bytes).toString('hex');

const authPassword = secret(18);
const corePassword = secret(18);
const chatPassword = secret(18);
const rmqPassword = secret(18);
const grafanaPassword = secret(12);

const codespaceDomain = process.env.GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN || 'app.github.dev';
const frontendOrigin = process.env.CODESPACE_NAME
  ? `https://${process.env.CODESPACE_NAME}-3000.${codespaceDomain}`
  : 'http://localhost:3000';
const gatewayOrigin = process.env.CODESPACE_NAME
  ? `https://${process.env.CODESPACE_NAME}-4000.${codespaceDomain}`
  : 'http://localhost:4000';

const values = {
  FRONTEND_ORIGIN: frontendOrigin,
  API_GATEWAY_ORIGIN: gatewayOrigin,
  NEXT_PUBLIC_API_URL: gatewayOrigin,
  NEXT_PUBLIC_WS_URL: gatewayOrigin,
  JWT_SECRET: secret(32),
  AUTH_DB_PASSWORD: authPassword,
  AUTH_DB_ROOT_PASSWORD: secret(18),
  AUTH_DATABASE_URL: `mysql://fwf_auth_user:${authPassword}@127.0.0.1:3307/fwf_auth`,
  CORE_DB_PASSWORD: corePassword,
  CORE_DB_ROOT_PASSWORD: secret(18),
  CORE_DATABASE_URL: `mysql://fwf_core_user:${corePassword}@127.0.0.1:3308/fwf_core`,
  CHAT_DB_PASSWORD: chatPassword,
  CHAT_DB_ROOT_PASSWORD: secret(18),
  CHAT_DATABASE_URL: `mysql://fwf_chat_user:${chatPassword}@127.0.0.1:3309/fwf_chat`,
  RABBITMQ_PASSWORD: rmqPassword,
  RABBITMQ_URL: `amqp://fwf_mq:${rmqPassword}@127.0.0.1:5672`,
  GRAFANA_ADMIN_PASSWORD: grafanaPassword,
};

const rootDir = resolve(__dirname, '..');
const template = readFileSync(resolve(rootDir, '.env.example'), 'utf8');
const content = template.replace(/^([A-Z_]+)=.*$/gm, (line, key) =>
  Object.hasOwn(values, key) ? `${key}=${values[key]}` : line,
);

try {
  writeFileSync(resolve(rootDir, '.env'), content, { flag: 'wx', mode: 0o600 });
  console.log('Created .env with unique secrets for microservices, 3 databases, RabbitMQ and Grafana.');
} catch (error) {
  if (error.code !== 'EEXIST') throw error;
  console.log('Existing .env preserved. Compare it with .env.example if new variables were added.');
}
