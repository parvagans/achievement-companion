import assert from 'node:assert/strict';
import test from 'node:test';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {readFileSync} from 'node:fs';
import {DeckyResponsiveGameTitle} from '../src/platform/decky/decky-responsive-game-title';

test('QAM game titles wrap without a two-line truncation even before measurement',()=>{
 const title="Tony Hawk's Underground [Subset - RAdical Custom Goals & Gaps]";
 const html=renderToStaticMarkup(createElement(DeckyResponsiveGameTitle,{title,preferredFontSize:16,minimumFontSize:14,style:{overflow:'hidden',WebkitLineClamp:2}}));
 assert.match(html,/overflow:visible/);assert.match(html,/-webkit-line-clamp:unset/);assert.match(html,/white-space:normal/);assert.match(html,/RAdical Custom Goals/);
});
