// The worker owns one stop barrier shared by shutdown, lease and journal RPC.
let stopping = false;
let confirmed = false;

export const privacyStopState = Object.freeze({
  isStopping: () => stopping,
  isConfirmed: () => confirmed,
  begin() {
    stopping = true;
    confirmed = false;
  },
  confirm(value: boolean) {
    confirmed = value;
    return confirmed;
  },
  reset() {
    confirmed = false;
    stopping = false;
  },
});
