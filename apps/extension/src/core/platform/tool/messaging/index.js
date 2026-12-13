'use strict';

// Classic content scripts can be injected again into the same document.
var ToolMessaging = Object.freeze({
  create: (api) => createMessagingTool(createChromeMessagingAdapter(api)),
});
