import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { RequestHandler } from 'express';
import { hasYearInReviewBanner, YearInReviewStrip } from '../../shared/yearInReviewAnnouncement';

// Render for both standalone public documents and the SPA's initial paint.
// No account lookup, Stripe request, deadline script, or cache change.

export const yearInReviewAnnouncement: RequestHandler = (req, res, next) => {
  if (!['GET','HEAD'].includes(req.method) || !hasYearInReviewBanner(req.path)) return next();
  const strip = renderToStaticMarkup(<YearInReviewStrip/>);
  const send = res.send;
  res.send = function(body) {
    const type = String(this.getHeader('Content-Type') || 'text/html');
    if (this.statusCode === 200 && type.startsWith('text/html') && typeof body === 'string') {
      body = body.replace(/<body(?:\s[^>]*)?>/i, match => match + strip);
    }
    return send.call(this, body);
  };
  next();
};
