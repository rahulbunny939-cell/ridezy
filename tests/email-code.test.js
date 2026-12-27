import test from 'node:test';
import assert from 'node:assert/strict';
import { emailError } from '../src/lib/email-code.js';

test('code errors are explained without leaking provider messages', () => {
  assert.match(emailError({code:'otp_expired',message:'Token has expired or is invalid'}),/wrong or has expired/);
  assert.match(emailError({code:'over_email_send_rate_limit'}),/Wait a minute/);
  for (const error of [undefined,new Error('smtp: secret-host refused'),{code:'unexpected_failure'}])
    assert.match(emailError(error),/^Something went wrong/);
});
