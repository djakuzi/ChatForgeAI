'use strict';

const ToolMessaging = Object.freeze({
  create: (api) => createMessagingTool(createChromeMessagingAdapter(api)),
});
