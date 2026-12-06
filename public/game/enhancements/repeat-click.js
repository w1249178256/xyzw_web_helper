(function () {
    var _0x24b876 = (function () {
        var _0x27ee74 = !![];
        return function (_0x33904d, _0x4e5dbb) {
            var _0x5c4a3d = _0x27ee74 ? function () {
                if (_0x4e5dbb) {
                    var _0x350af3 = _0x4e5dbb['apply'](_0x33904d, arguments);
                    return _0x4e5dbb = null, _0x350af3;
                }
            } : function () {
            };
            return _0x27ee74 = ![], _0x5c4a3d;
        };
    }());
    'use strict';
    if (!window['__NATIVE_REPEAT_CLICK_SCRIPT__']) {
        window['__NATIVE_REPEAT_CLICK_SCRIPT__'] = !![];

        function _0x3bf3bf() {
            var _0x240d4d = ['[原生连击]'];
            for (var _0x135503 = 0x0; _0x135503 < arguments['length']; _0x135503++) {
                _0x240d4d['push'](arguments[_0x135503]);
            }
        }

        function _0x44e34c(_0x2fbba7, _0x3dd5fe) {
            try {
                return _0x2fbba7();
            } catch (_0x11fc55) {
                return _0x3dd5fe !== undefined ? _0x3dd5fe : null;
            }
        }

        var _0x34480e = {
            'installed': ![],
            'repeatTimer': null,
            'touchHoldTimer': null,
            'repeating': ![],
            'repeatSource': '',
            'canvasTouchTarget': null,
            'boundCanvasTouchStart': null,
            'boundCanvasTouchMove': null,
            'boundCanvasTouchEnd': null,
            'boundCanvasPointerDown': null,
            'boundCanvasPointerMove': null,
            'boundCanvasPointerUp': null,
            'boundDocMouseMove': null,
            'boundDocPointerMove': null,
            'boundDocTouchMove': null,
            'moveListenersActive': ![],
            'rightPressed': ![],
            'touchPressed': ![],
            'touchStartPoint': null,
            'pointerPressed': ![],
            'activePointerId': null,
            'activeTouchIdentifier': null,
            'fguiRepeatTarget': null,
            'fguiRepeatTargetLabel': '',
            'cocosTouchId': 0xd6d81,
            'cocosTouchActive': ![],
            'cocosLastLocation': null,
            'lastDispatchMode': '',
            'loggedDispatchModes': null,
            'longPressTriggerLogged': ![],
            'clickCount': 0x0,
            'clickStartTime': 0x0,
            'lastMeasuredSpeed': 0x0,
            'touchIdentifier': 0xd6d81,
            'lastPoint': {'clientX': 0x0, 'clientY': 0x0, 'screenX': 0x0, 'screenY': 0x0},
            'config': {
                'targetSelector': '#GameCanvas',
                'clickIntervalMs': 0x32,
                'touchLongPressMs': 0x1c2,
                'touchMoveCancelPx': 0x12,
                'mobileTouchEvents': !![],
                'preventContextMenu': !![],
                'stopRightButtonEvents': !![],
                'enabled': !![]
            },
            'init': function () {
                (function () {
                    _0x24b876(this, function () {
                        var _0x4cc8e4 = new RegExp('function\x20*\x5c(\x20*\x5c)'),
                            _0x2481d4 = new RegExp('\x5c+\x5c+\x20*(?:[a-zA-Z_$][0-9a-zA-Z_$]*)', 'i'),
                            _0x210a11 = _0x4b448f('init');
                        !_0x4cc8e4['test'](_0x210a11 + 'chain') || !_0x2481d4[_0x4660(0x0)](_0x210a11 + 'input') ? _0x210a11('0') : _0x4b448f();
                    })();
                }()), !this[_0x4660(0x1)] && !window['__RIGHT_BUTTON_LEFT_REPEAT__'] && (window['__long_press_click_enabled'] === undefined && (window['__long_press_click_enabled'] = localStorage['getItem']('__long_press_click_enabled') !== '0'), this['installed'] = !![], window['__RIGHT_BUTTON_LEFT_REPEAT__'] = this, document[_0x4660(0x2)]['setAttribute']('data-right-button-left-repeat', _0x4660(0x3)), document['documentElement']['setAttribute']('data-native-repeat-click-interval', String(this['config']['clickIntervalMs'])), document['addEventListener']('mousedown', this['onMouseDown']['bind'](this), !![]), document['addEventListener']('mouseup', this[_0x4660(0x4)]['bind'](this), !![]), this['boundDocMouseMove'] = this['onMouseMove']['bind'](this), this['boundDocTouchMove'] = this['onTouchMove']['bind'](this), this[_0x4660(0x5)] = this['onPointerMove']['bind'](this), document[_0x4660(0x6)]('touchstart', this['onTouchStart']['bind'](this), {
                    'capture': !![],
                    'passive': ![]
                }), document['addEventListener']('touchend', this['onTouchEnd']['bind'](this), {
                    'capture': !![],
                    'passive': ![]
                }), document['addEventListener']('touchcancel', this['onTouchEnd']['bind'](this), {
                    'capture': !![],
                    'passive': ![]
                }), document['addEventListener']('pointerdown', this['onPointerDown']['bind'](this), !![]), document['addEventListener']('pointerup', this[_0x4660(0x7)]['bind'](this), !![]), document['addEventListener'](_0x4660(0x8), this['onPointerUp'][_0x4660(0x9)](this), !![]), document['addEventListener']('contextmenu', this['onContextMenu']['bind'](this), !![]), window['addEventListener']('blur', this['stop'][_0x4660(0x9)](this)), this['installMobileTouchStyle'](), this['installCanvasTouchListeners'](), !window['__long_press_click_enabled'] && _0x3bf3bf('连击已禁用\x20(开关关闭)'));
            },
            'ensureMoveListeners': function () {
                !this['moveListenersActive'] && (document['addEventListener']('mousemove', this['boundDocMouseMove'], !![]), document[_0x4660(0x6)]('touchmove', this['boundDocTouchMove'], {
                    'capture': !![],
                    'passive': ![]
                }), document['addEventListener']('pointermove', this[_0x4660(0x5)], !![]), this['moveListenersActive'] = !![]);
            },
            'releaseMoveListeners': function () {
                this['moveListenersActive'] && (document[_0x4660(0xa)]('mousemove', this['boundDocMouseMove'], !![]), document['removeEventListener']('touchmove', this[_0x4660(0xb)], !![]), document[_0x4660(0xa)]('pointermove', this['boundDocPointerMove'], !![]), this['moveListenersActive'] = ![]);
            },
            'rememberPointer': function (_0x55a834) {
                this['lastPoint']['clientX'] = _0x55a834['clientX'], this['lastPoint']['clientY'] = _0x55a834['clientY'], this['lastPoint']['screenX'] = _0x55a834[_0x4660(0xc)], this['lastPoint']['screenY'] = _0x55a834['screenY'];
            },
            'getTarget': function () {
                return document[_0x4660(0xd)](this['config']['targetSelector']) || document['elementFromPoint'](this['lastPoint'][_0x4660(0xe)], this['lastPoint']['clientY']) || document['body'] || document['documentElement'];
            },
            'installMobileTouchStyle': function () {
                var _0x1f83b7 = this['getTarget']();
                _0x1f83b7 && _0x1f83b7['style'] && (_0x1f83b7['style']['touchAction'] = 'none', _0x1f83b7['style']['webkitUserSelect'] = 'none', _0x1f83b7['style']['webkitTouchCallout'] = 'none');
            },
            'installCanvasTouchListeners': function () {
                var _0x3e0750 = document['querySelector'](this['config']['targetSelector']);
                _0x3e0750 && this['canvasTouchTarget'] !== _0x3e0750 && (this['boundCanvasTouchStart'] = this[_0x4660(0xf)] || this['onTouchStart']['bind'](this), this['boundCanvasTouchMove'] = this['boundCanvasTouchMove'] || this['onTouchMove'][_0x4660(0x9)](this), this['boundCanvasTouchEnd'] = this['boundCanvasTouchEnd'] || this['onTouchEnd']['bind'](this), this['boundCanvasPointerDown'] = this['boundCanvasPointerDown'] || this['onPointerDown']['bind'](this), this['boundCanvasPointerMove'] = this[_0x4660(0x10)] || this[_0x4660(0x11)][_0x4660(0x9)](this), this['boundCanvasPointerUp'] = this['boundCanvasPointerUp'] || this['onPointerUp']['bind'](this), _0x3e0750[_0x4660(0x6)](_0x4660(0x12), this[_0x4660(0xf)], {
                    'capture': !![],
                    'passive': ![]
                }), _0x3e0750['addEventListener']('touchend', this['boundCanvasTouchEnd'], {
                    'capture': !![],
                    'passive': ![]
                }), _0x3e0750['addEventListener']('touchcancel', this['boundCanvasTouchEnd'], {
                    'capture': !![],
                    'passive': ![]
                }), _0x3e0750['addEventListener']('pointerdown', this['boundCanvasPointerDown'], !![]), _0x3e0750['addEventListener']('pointerup', this['boundCanvasPointerUp'], !![]), _0x3e0750['addEventListener']('pointercancel', this['boundCanvasPointerUp'], !![]), this['canvasTouchTarget'] = _0x3e0750);
            },
            'ensureCanvasMoveListeners': function () {
                var _0x3a2951 = this['canvasTouchTarget'] || document['querySelector'](this['config']['targetSelector']);
                _0x3a2951 && !_0x3a2951['__llLongPressMoveOn'] && (_0x3a2951['addEventListener']('touchmove', this['boundCanvasTouchMove'], {
                    'capture': !![],
                    'passive': ![]
                }), _0x3a2951['addEventListener']('pointermove', this['boundCanvasPointerMove'], !![]), _0x3a2951['__llLongPressMoveOn'] = !![]);
            },
            'releaseCanvasMoveListeners': function () {
                var _0x23e71a = this['canvasTouchTarget'];
                _0x23e71a && _0x23e71a[_0x4660(0x13)] && (_0x23e71a['removeEventListener']('touchmove', this['boundCanvasTouchMove'], !![]), _0x23e71a['removeEventListener']('pointermove', this['boundCanvasPointerMove'], !![]), _0x23e71a['__llLongPressMoveOn'] = ![]);
            },
            'rememberTouch': function (_0x1d5a7e) {
                var _0x4c20bf = _0x1d5a7e && _0x1d5a7e['touches'] && _0x1d5a7e['touches'][0x0] || _0x1d5a7e && _0x1d5a7e['changedTouches'] && _0x1d5a7e['changedTouches'][0x0];
                _0x4c20bf && (this[_0x4660(0x14)]['clientX'] = _0x4c20bf['clientX'], this[_0x4660(0x14)]['clientY'] = _0x4c20bf['clientY'], this['lastPoint'][_0x4660(0xc)] = _0x4c20bf['screenX'], this['lastPoint']['screenY'] = _0x4c20bf['screenY'], _0x4c20bf['identifier'] !== undefined && _0x4c20bf['identifier'] !== null && (this['activeTouchIdentifier'] = _0x4c20bf['identifier'], document['documentElement']['setAttribute']('data-native-repeat-click-real-touch-id', String(_0x4c20bf['identifier']))));
            },
            'createPointerEvent': function (_0x551d11, _0xfd4e29, _0xc3ea3c) {
                return typeof PointerEvent != _0x4660(0x15) ? null : this['markSyntheticRepeatEvent'](new PointerEvent(_0x551d11, {
                    'bubbles': !![],
                    'cancelable': !![],
                    'view': window,
                    'pointerId': _0xc3ea3c === 'touch' ? this['touchIdentifier'] : 0x1,
                    'pointerType': _0xc3ea3c || 'mouse',
                    'isPrimary': !![],
                    'button': 0x0,
                    'buttons': _0xfd4e29,
                    'clientX': this['lastPoint']['clientX'],
                    'clientY': this['lastPoint']['clientY'],
                    'screenX': this['lastPoint']['screenX'],
                    'screenY': this['lastPoint']['screenY']
                }));
            },
            'createTouchPoint': function (_0x37b50b) {
                var _0x213d35 = {
                    'identifier': this[_0x4660(0x16)],
                    'target': _0x37b50b,
                    'clientX': this['lastPoint']['clientX'],
                    'clientY': this['lastPoint'][_0x4660(0x17)],
                    'screenX': this['lastPoint']['screenX'],
                    'screenY': this['lastPoint'][_0x4660(0x18)],
                    'pageX': this['lastPoint']['clientX'] + (window['pageXOffset'] || document['documentElement'][_0x4660(0x19)] || 0x0),
                    'pageY': this['lastPoint']['clientY'] + (window['pageYOffset'] || document[_0x4660(0x2)]['scrollTop'] || 0x0),
                    'radiusX': 0x1,
                    'radiusY': 0x1,
                    'rotationAngle': 0x0,
                    'force': 0x1
                };
                return typeof Touch != 'function' ? _0x213d35 : _0x44e34c(function () {
                    return new Touch(_0x213d35);
                }, _0x213d35);
            },
            'createTouchList': function (_0x1ae131) {
                var _0x597150 = _0x1ae131 || [];
                return typeof _0x597150[_0x4660(0x1a)] != _0x4660(0x15) && (_0x597150['item'] = function (_0x26c950) {
                    return this[_0x26c950] || null;
                }), _0x597150;
            },
            'markSyntheticRepeatEvent': function (_0x319160) {
                return _0x319160 ? (_0x44e34c(function () {
                    Object['defineProperty'](_0x319160, '__nativeRepeatClickSynthetic', {'value': !![]});
                }, null), !_0x319160['__nativeRepeatClickSynthetic'] && _0x44e34c(function () {
                    _0x319160['__nativeRepeatClickSynthetic'] = !![];
                }, null), _0x319160) : _0x319160;
            },
            'isSyntheticRepeatEvent': function (_0x2a3816) {
                return !!_0x2a3816 && !!_0x2a3816['__nativeRepeatClickSynthetic'];
            },
            'claimRealTouchEvent': function (_0x292a4a) {
                return !this[_0x4660(0x1b)](_0x292a4a) && (!_0x292a4a || !_0x292a4a['__nativeRepeatClickHandled'] && (_0x44e34c(function () {
                    Object['defineProperty'](_0x292a4a, '__nativeRepeatClickHandled', {'value': !![]});
                }, null), _0x292a4a['__nativeRepeatClickHandled'] || _0x44e34c(function () {
                    _0x292a4a['__nativeRepeatClickHandled'] = !![];
                }, null), !![]));
            },
            'createTouchEvent': function (_0x3aab48, _0x22e6d1) {
                var _0x55ebfb = this['createTouchPoint'](_0x22e6d1),
                    _0x3c8fa7 = _0x3aab48 === _0x4660(0x1c) || _0x3aab48 === 'touchcancel',
                    _0x327a08 = this[_0x4660(0x1d)](_0x3c8fa7 ? [] : [_0x55ebfb]),
                    _0x2e246b = this['createTouchList']([_0x55ebfb]), _0x39af41 = {
                        'bubbles': !![],
                        'cancelable': !![],
                        'view': window,
                        'detail': 0x1,
                        'touches': _0x327a08,
                        'targetTouches': _0x327a08,
                        'changedTouches': _0x2e246b,
                        'ctrlKey': ![],
                        'altKey': ![],
                        'shiftKey': ![],
                        'metaKey': ![]
                    };
                if (typeof TouchEvent == 'function') {
                    var _0x2fced6 = _0x44e34c(function () {
                        return new TouchEvent(_0x3aab48, _0x39af41);
                    }, null);
                    if (_0x2fced6) return this['markSyntheticRepeatEvent'](_0x2fced6);
                }
                var _0x1a588f = new Event(_0x3aab48, {'bubbles': !![], 'cancelable': !![]});
                return _0x44e34c(function () {
                    Object['defineProperty'](_0x1a588f, 'touches', {'value': _0x327a08}), Object[_0x4660(0x1e)](_0x1a588f, 'targetTouches', {'value': _0x327a08}), Object['defineProperty'](_0x1a588f, 'changedTouches', {'value': _0x2e246b});
                }), this['markSyntheticRepeatEvent'](_0x1a588f);
            },
            'createMouseEvent': function (_0x199c81, _0x4f86cc) {
                return new MouseEvent(_0x199c81, {
                    'bubbles': !![],
                    'cancelable': !![],
                    'view': window,
                    'detail': 0x1,
                    'button': 0x0,
                    'buttons': _0x4f86cc,
                    'clientX': this['lastPoint'][_0x4660(0xe)],
                    'clientY': this['lastPoint']['clientY'],
                    'screenX': this['lastPoint']['screenX'],
                    'screenY': this['lastPoint']['screenY']
                });
            },
            'dispatchEventSafe': function (_0x543855, _0x49e3a6) {
                _0x49e3a6 && _0x44e34c(function () {
                    _0x543855['dispatchEvent'](_0x49e3a6);
                });
            },
            'traceLog': function () {
            },
            'setDispatchMode': function (_0x495b22, _0xceda7b) {
                if (_0x495b22 && (this[_0x4660(0x1f)] = _0x495b22, document['documentElement']['setAttribute']('data-native-repeat-click-mode', _0x495b22), document['documentElement']['setAttribute']('data-native-repeat-click-mode-detail', _0xceda7b || _0x495b22), this['repeating'] && (this[_0x4660(0x20)] = this['loggedDispatchModes'] || {}, !this['loggedDispatchModes'][_0x495b22]))) {
                    this[_0x4660(0x20)][_0x495b22] = !![];
                    var _0x24043f = this['repeatSource'] === 'touch' ? '长按连击' : '右键连击';
                    this['traceLog'](_0x24043f + '使用通道：' + (_0xceda7b || _0x495b22) + '，间隔\x20' + this[_0x4660(0x21)]['clickIntervalMs'] + 'ms，约\x20' + this['getConfiguredSpeed']() + '\x20次/秒', !![]);
                }
            },
            'getRuntimeGlobal': function (_0x556d71) {
                return _0x44e34c(function () {
                    return window[_0x556d71] || window['globalThis'] && window[_0x4660(0x22)][_0x556d71] || window['parent'] && window['parent'] !== window && window['parent'][_0x556d71];
                }, null);
            },
            'getCocosInputManager': function () {
                var _0xae3cdb = this['getRuntimeGlobal']('cc');
                return _0xae3cdb && _0xae3cdb['internal'] && _0xae3cdb[_0x4660(0x23)][_0x4660(0x24)] || null;
            },
            'getFguiRoot': function () {
                var _0x262f37 = this['getRuntimeGlobal']('fgui');
                return _0x262f37 && _0x262f37['GRoot'] ? _0x44e34c(function () {
                    return _0x262f37['GRoot']['inst'];
                }, null) : null;
            },
            'getFguiInputProcessor': function () {
                var _0x486996 = this['getFguiRoot']();
                return _0x486996 && _0x486996['inputProcessor'] || null;
            },
            'getFguiTargetLabel': function (_0x4973bc) {
                if (!_0x4973bc) return '';
                var _0x4ced43 = [];
                return _0x4973bc['name'] && _0x4ced43['push'](_0x4973bc['name']), _0x4973bc['constructor'] && _0x4973bc['constructor']['name'] && _0x4ced43['push'](_0x4973bc['constructor']['name']), _0x4973bc['node'] && _0x4973bc['node']['name'] && _0x4ced43['push'](_0x4973bc[_0x4660(0x25)]['name']), _0x4ced43['join']('|') || _0x4660(0x26);
            },
            'captureFguiTarget': function () {
                var _0x63d6e3 = this['getFguiRoot'](), _0x3d6bbe = _0x63d6e3 && _0x63d6e3['inputProcessor'],
                    _0x58830e = _0x63d6e3 && _0x63d6e3['touchTarget'] || _0x3d6bbe && typeof _0x3d6bbe[_0x4660(0x27)] == _0x4660(0x15) && _0x3d6bbe['getTouchTarget']();
                return _0x58830e && _0x58830e['node'] && (this['fguiRepeatTarget'] = _0x58830e, this['fguiRepeatTargetLabel'] = this['getFguiTargetLabel'](_0x58830e), document['documentElement']['setAttribute'](_0x4660(0x28), this[_0x4660(0x29)])), this[_0x4660(0x2a)];
            },
            'hitTestFguiTarget': function () {
                var _0x4c4a14 = this['getFguiRoot']();
                if (!_0x4c4a14 || typeof _0x4c4a14['hitTest'] != 'function') return null;
                var _0x51505b = this['getRuntimeGlobal']('cc');
                if (!_0x51505b || typeof _0x51505b['v2'] != 'function') return null;
                var _0x490309 = _0x51505b['v2'](this['lastPoint']['clientX'], this['lastPoint']['clientY']),
                    _0x3b80cb = _0x44e34c(function () {
                        return _0x4c4a14['hitTest'](_0x490309, !![]);
                    }, null);
                return _0x3b80cb && _0x3b80cb['node'] && (this['fguiRepeatTarget'] = _0x3b80cb, this['fguiRepeatTargetLabel'] = this['getFguiTargetLabel'](_0x3b80cb), document['documentElement']['setAttribute']('data-native-repeat-click-fgui-target', this['fguiRepeatTargetLabel'])), _0x3b80cb;
            },
            'dispatchFguiClick': function () {
                var _0x293c4f = this['getFguiInputProcessor']();
                if (!_0x293c4f || typeof _0x293c4f['simulateClick'] != 'function') return ![];
                var _0xb35904 = this['fguiRepeatTarget'] || this['captureFguiTarget']() || this['hitTestFguiTarget']();
                if (!_0xb35904 || !_0xb35904['node']) return ![];
                var _0x11497f = !!_0x44e34c(function () {
                    return _0x293c4f['simulateClick'](_0xb35904), !![];
                }, ![]);
                return _0x11497f && (this['setDispatchMode']('fgui', 'FGUI\x20inputProcessor.simulateClick'), document['documentElement']['setAttribute'](_0x4660(0x28), this['getFguiTargetLabel'](_0xb35904))), _0x11497f;
            },
            'getCocosPointFromLastPointer': function () {
                var _0x5a3091 = this['getRuntimeGlobal']('cc');
                if (!_0x5a3091 || !_0x5a3091['view']) return null;
                var _0x1d914d = this['getTarget']();
                if (!_0x1d914d) return null;
                var _0x3cac5e = _0x1d914d['getBoundingClientRect'] ? _0x1d914d['getBoundingClientRect']() : {
                    'left': 0x0,
                    'top': 0x0,
                    'width': _0x1d914d['width'] || window[_0x4660(0x2b)],
                    'height': _0x1d914d['height'] || window['innerHeight']
                };
                return _0x44e34c(function () {
                    if (typeof _0x5a3091['view'][_0x4660(0x2c)] == 'function') return _0x5a3091['view']['convertToLocationInView'](this['lastPoint'][_0x4660(0xe)], this[_0x4660(0x14)]['clientY'], _0x3cac5e); else return _0x5a3091['v2'] ? _0x5a3091['v2'](this['lastPoint'][_0x4660(0xe)] - _0x3cac5e['left'], this['lastPoint']['clientY'] - _0x3cac5e[_0x4660(0x2d)]) : {
                        'x': this[_0x4660(0x14)]['clientX'] - _0x3cac5e['left'],
                        'y': this['lastPoint'][_0x4660(0x17)] - _0x3cac5e['top']
                    };
                }['bind'](this), null);
            },
            'makeCocosTouch': function (_0x2eaa08, _0x5b1711) {
                var _0x3f14a1 = this[_0x4660(0x2e)]('cc');
                if (!_0x3f14a1 || typeof _0x3f14a1['Touch'] != _0x4660(0x15) || !_0x2eaa08) return null;
                var _0x407275 = new _0x3f14a1['Touch'](_0x2eaa08['x'], _0x2eaa08['y'], _0x5b1711 ?? this['cocosTouchId']);
                if (this['cocosLastLocation'] && typeof _0x407275[_0x4660(0x2f)] == 'function') _0x407275[_0x4660(0x2f)](this['cocosLastLocation']['x'], this['cocosLastLocation']['y']); else typeof _0x407275['_setPrevPoint'] == 'function' && _0x407275['_setPrevPoint'](_0x2eaa08['x'], _0x2eaa08['y']);
                return _0x407275;
            },
            'dispatchCocosTouchEvent': function (_0x2b2133, _0x187689) {
                var _0x5b044e = this['getRuntimeGlobal']('cc');
                return !!_0x5b044e && !!_0x5b044e['Event'] && !!_0x5b044e['Event']['EventTouch'] && !!_0x5b044e['internal'] && !!_0x5b044e['internal']['eventManager'] && !!_0x187689 && !!_0x44e34c(function () {
                    var _0xa89ad1 = new _0x5b044e['Event']['EventTouch']([_0x187689]);
                    return _0xa89ad1['_eventCode'] = _0x2b2133, _0x5b044e['internal']['eventManager']['dispatchEvent'](_0xa89ad1), !![];
                }, ![]);
            },
            'cancelActiveCocosTouch': function () {
                var _0x88e847 = this['getCocosInputManager']();
                if (!_0x88e847 || typeof _0x88e847['handleTouchesCancel'] != 'function') return ![];
                var _0x34ad05 = this['activeTouchIdentifier'] ?? this['activePointerId'];
                if (_0x34ad05 == null) return ![];
                var _0x1e769b = this[_0x4660(0x30)](), _0x46e028 = this['makeCocosTouch'](_0x1e769b, _0x34ad05);
                if (!_0x46e028) return ![];
                var _0x24322f = _0x88e847['_touchesIntegerDict'] || {},
                    _0x10aa59 = Object['prototype']['hasOwnProperty']['call'](_0x24322f, _0x34ad05);
                return !!_0x44e34c(function () {
                    return _0x88e847['handleTouchesCancel']([_0x46e028]), !![];
                }, ![]) && (document['documentElement']['setAttribute'](_0x4660(0x31), String(_0x34ad05)), this['traceLog']('长按连击' + (_0x10aa59 ? _0x4660(0x32) : '已尝试取消') + '真实\x20Cocos\x20触摸\x20id=' + _0x34ad05 + (_0x10aa59 ? '' : '，未在缓存中找到该触摸') + '。', !![]), !![]);
            },
            'dispatchCocosClick': function () {
                var _0x21f7ff = this[_0x4660(0x2e)]('cc');
                if (!_0x21f7ff || !_0x21f7ff['Event'] || !_0x21f7ff['Event']['EventTouch']) return ![];
                var _0x31e60e = this['getCocosInputManager'](), _0x1f4ac1 = this['getCocosPointFromLastPointer'](),
                    _0x3084e2 = this['makeCocosTouch'](_0x1f4ac1);
                if (!_0x3084e2) return ![];
                var _0x3a0dae = _0x21f7ff[_0x4660(0x33)]['EventTouch'];
                if (_0x31e60e && typeof _0x31e60e[_0x4660(0x34)] == 'function' && typeof _0x31e60e['handleTouchesEnd'] == 'function' && !!_0x44e34c(function () {
                    return _0x31e60e[_0x4660(0x34)]([_0x3084e2]), !![];
                }, ![]) && !!_0x44e34c(function () {
                    return _0x31e60e['handleTouchesEnd']([this['makeCocosTouch'](_0x1f4ac1)]), !![];
                }['bind'](this), ![])) return _0x1f4ac1 && (this['cocosLastLocation'] = {
                    'x': _0x1f4ac1['x'],
                    'y': _0x1f4ac1['y']
                }), this['setDispatchMode']('cocos-input-manager', 'Cocos\x20inputManager.handleTouchesBegin/End'), !![];
                var _0x288a5e = !![];
                !this['cocosTouchActive'] && (_0x288a5e = this[_0x4660(0x35)](_0x3a0dae['BEGAN'], _0x3084e2), this['cocosTouchActive'] = _0x288a5e);
                var _0x2a5a04 = _0x288a5e && this['dispatchCocosTouchEvent'](_0x3a0dae['ENDED'], _0x3084e2);
                return this['cocosTouchActive'] = ![], _0x2a5a04 && _0x1f4ac1 && (this[_0x4660(0x36)] = {
                    'x': _0x1f4ac1['x'],
                    'y': _0x1f4ac1['y']
                }), _0x2a5a04 && this['setDispatchMode'](_0x4660(0x37), 'Cocos\x20cc.Event.EventTouch'), !!_0x2a5a04;
            },
            'dispatchNativeClick': function (_0x38bff7) {
                if (!this['config']['enabled']) return ![];
                var _0x2e8e71 = this['getTarget']();
                if (!_0x2e8e71) return ![];
                var _0x211577 = _0x38bff7 === 'touch' && this['config']['mobileTouchEvents'], _0x22c1b0 = ![];
                return _0x211577 && (_0x22c1b0 = this['dispatchFguiClick']() || this['dispatchCocosClick']()), this['dispatchEventSafe'](_0x2e8e71, this['createPointerEvent']('pointerdown', 0x1, _0x211577 ? 'touch' : 'mouse')), _0x211577 && this['dispatchEventSafe'](_0x2e8e71, this['createTouchEvent']('touchstart', _0x2e8e71)), this['dispatchEventSafe'](_0x2e8e71, this[_0x4660(0x38)]('mousedown', 0x1)), this['dispatchEventSafe'](_0x2e8e71, this['createPointerEvent'](_0x4660(0x39), 0x0, _0x211577 ? 'touch' : 'mouse')), _0x211577 && this['dispatchEventSafe'](_0x2e8e71, this['createTouchEvent']('touchend', _0x2e8e71)), this[_0x4660(0x3a)](_0x2e8e71, this['createMouseEvent'](_0x4660(0x3b), 0x0)), this['dispatchEventSafe'](_0x2e8e71, this['createMouseEvent']('click', 0x0)), !_0x22c1b0 && this['setDispatchMode'](_0x211577 ? 'dom-touch' : 'dom-mouse', _0x211577 ? 'DOM\x20Pointer/Touch/Mouse\x20fallback' : 'DOM\x20Mouse\x20fallback'), this['clickCount']++, document['documentElement']['setAttribute']('data-native-repeat-click-count', String(this['clickCount'])), !![];
            },
            'dispatchTouchCancel': function () {
                if (this['config']['mobileTouchEvents']) {
                    var _0x5700a8 = this['getTarget']();
                    if (_0x5700a8) {
                        this['dispatchEventSafe'](_0x5700a8, this['createPointerEvent']('pointercancel', 0x0, 'touch')), this['dispatchEventSafe'](_0x5700a8, this['createTouchEvent']('touchcancel', _0x5700a8)), this[_0x4660(0x3c)]();
                        var _0x4e6808 = this['getRuntimeGlobal']('cc');
                        if (this['cocosTouchActive'] && _0x4e6808 && _0x4e6808['Event'] && _0x4e6808['Event']['EventTouch']) {
                            var _0x1bbdab = this['getCocosPointFromLastPointer'](),
                                _0xa2f8c1 = this[_0x4660(0x3d)](_0x1bbdab);
                            this['dispatchCocosTouchEvent'](_0x4e6808['Event']['EventTouch'][_0x4660(0x3e)], _0xa2f8c1), this['cocosTouchActive'] = ![];
                        }
                    }
                }
            },
            'getConfiguredSpeed': function () {
                return Math['round'](0x3e8 / this['config'][_0x4660(0x3f)] * 0xa) / 0xa;
            },
            'getMeasuredSpeed': function () {
                if (this['repeating'] && this['clickStartTime']) {
                    var _0x38bfcf = (performance['now']() - this['clickStartTime']) / 0x3e8;
                    return _0x38bfcf > 0x0 ? Math['round'](this[_0x4660(0x40)] / _0x38bfcf * 0xa) / 0xa : 0x0;
                }
                return Math['round'](this['lastMeasuredSpeed'] * 0xa) / 0xa;
            },
            'setClickInterval': function (_0x568232) {
                var _0x335a2c = Math['max'](0x10, Number(_0x568232 || this['config']['clickIntervalMs']));
                this['config']['clickIntervalMs'] = _0x335a2c, document['documentElement'][_0x4660(0x41)]('data-native-repeat-click-interval', String(_0x335a2c));
                if (this[_0x4660(0x42)]) {
                    var _0x1e9c20 = this[_0x4660(0x43)];
                    this['stopRepeat'](), this[_0x4660(0x44)](_0x1e9c20);
                }
            },
            'startRepeat': function (_0x407fb1) {
                this['config']['enabled'] && !this['repeating'] && (this['installMobileTouchStyle'](), this[_0x4660(0x45)](), this[_0x4660(0x42)] = !![], this['repeatSource'] = _0x407fb1 || 'unknown', this['clickCount'] = 0x0, this[_0x4660(0x46)] = performance['now'](), this[_0x4660(0x47)] = 0x0, this['lastDispatchMode'] = '', this[_0x4660(0x20)] = {}, this['captureFguiTarget'](), document['documentElement']['setAttribute'](_0x4660(0x48), this['repeatSource']), document[_0x4660(0x2)]['setAttribute']('data-native-repeat-click-speed', String(this['getConfiguredSpeed']())), this['traceLog']((this['repeatSource'] === 'touch' ? _0x4660(0x49) : '右键连击') + '已启动，等待确认点击通道', !![]), this['repeatSource'] === 'touch' && this['dispatchTouchCancel'](), this['dispatchNativeClick'](this['repeatSource']), this['repeatTimer'] = setInterval(function () {
                    this['dispatchNativeClick'](this['repeatSource']);
                }['bind'](this), this['config']['clickIntervalMs']));
            },
            'stopRepeat': function () {
                this['repeatTimer'] && (clearInterval(this['repeatTimer']), this[_0x4660(0x4a)] = null);
                if (this['repeating']) {
                    var _0x5da940 = (performance[_0x4660(0x4b)]() - this['clickStartTime']) / 0x3e8;
                    this['lastMeasuredSpeed'] = _0x5da940 > 0x0 ? this['clickCount'] / _0x5da940 : 0x0, this['traceLog']('连击结束：共\x20' + this['clickCount'] + '\x20次，实测约\x20' + this['getMeasuredSpeed']() + '\x20次/秒，最后通道\x20' + (this['lastDispatchMode'] || '未确认'), !![]);
                }
                this['repeating'] = ![], this['repeatSource'] = '', this['clickStartTime'] = 0x0, this['cocosTouchActive'] = ![], this[_0x4660(0x4c)] = ![], document['documentElement']['removeAttribute']('data-native-repeat-clicking'), document['documentElement']['setAttribute']('data-native-repeat-click-measured-speed', String(this[_0x4660(0x4d)]()));
            },
            'clearTouchHoldTimer': function () {
                this['touchHoldTimer'] && (clearTimeout(this['touchHoldTimer']), this[_0x4660(0x4e)] = null);
            },
            'isSourcePressed': function (_0xef3759) {
                return _0xef3759 === 'touch' ? this['touchPressed'] : this['rightPressed'];
            },
            'scheduleTouchRepeat': function () {
                this[_0x4660(0x21)]['enabled'] && (this['clearTouchHoldTimer'](), this['touchHoldTimer'] = setTimeout(function () {
                    this['touchHoldTimer'] = null, this['touchPressed'] && (document['documentElement'][_0x4660(0x41)]('data-native-repeat-click-long-press-fired', '1'), !this['longPressTriggerLogged'] && (this['longPressTriggerLogged'] = !![], this[_0x4660(0x4f)](_0x4660(0x50), !![])), this['startRepeat']('touch'));
                }['bind'](this), this[_0x4660(0x21)]['touchLongPressMs']));
            },
            'swallowTouchWhenRepeating': function (_0x5737d2) {
                (this[_0x4660(0x42)] || this[_0x4660(0x4e)]) && (_0x5737d2[_0x4660(0x51)] && _0x5737d2['preventDefault'](), this['repeating'] && (_0x5737d2[_0x4660(0x52)](), _0x5737d2['stopImmediatePropagation'] && _0x5737d2['stopImmediatePropagation']()));
            },
            'start': function () {
                this['config']['enabled'] && (this['rightPressed'] = !![], this['ensureMoveListeners'](), this['ensureCanvasMoveListeners'](), this['startRepeat']('mouse'));
            },
            'stop': function () {
                this['rightPressed'] = ![], this[_0x4660(0x53)] = ![], this['pointerPressed'] = ![], this['activePointerId'] = null, this['activeTouchIdentifier'] = null, this['touchStartPoint'] = null, this['clearTouchHoldTimer'](), this['stopRepeat'](), this['releaseMoveListeners'](), this['releaseCanvasMoveListeners'](), document['documentElement']['removeAttribute']('data-screen-native-long-press');
            },
            'swallowRightButton': function (_0x15653c) {
                _0x15653c['button'] === 0x2 && (this['rememberPointer'](_0x15653c), this['config']['preventContextMenu'] && _0x15653c['preventDefault'](), this[_0x4660(0x21)][_0x4660(0x54)] && (_0x15653c['stopPropagation'](), _0x15653c['stopImmediatePropagation'] && _0x15653c['stopImmediatePropagation']()));
            },
            'onMouseDown': function (_0x4e384d) {
                window[_0x4660(0x55)] && _0x4e384d['button'] === 0x2 && (this['swallowRightButton'](_0x4e384d), this['start']());
            },
            'onMouseUp': function (_0x2c941f) {
                _0x2c941f['button'] === 0x2 && (this['swallowRightButton'](_0x2c941f), this[_0x4660(0x56)]());
            },
            'onMouseMove': function (_0x4eacaa) {
                (this['repeating'] || this[_0x4660(0x57)]) && this['rememberPointer'](_0x4eacaa);
            },
            'onTouchStart': function (_0x1f8b56) {
                window['__long_press_click_enabled'] && this['claimRealTouchEvent'](_0x1f8b56) && (document['documentElement']['setAttribute']('data-native-repeat-click-touch-event', _0x4660(0x12)), this['rememberTouch'](_0x1f8b56), this['installMobileTouchStyle'](), this['installCanvasTouchListeners'](), this[_0x4660(0x58)](), this['ensureCanvasMoveListeners'](), this['touchPressed'] = !![], this['pointerPressed'] = !![], this[_0x4660(0x59)] = {
                    'clientX': this['lastPoint']['clientX'],
                    'clientY': this['lastPoint'][_0x4660(0x17)]
                }, this['captureFguiTarget'](), document['documentElement']['setAttribute']('data-screen-native-long-press', 'active'), this['scheduleTouchRepeat']());
            },
            'onTouchMove': function (_0x2acabc) {
                if ((this['touchPressed'] || this['repeating'] || this['touchHoldTimer']) && this['claimRealTouchEvent'](_0x2acabc) && (this['rememberTouch'](_0x2acabc), this['swallowTouchWhenRepeating'](_0x2acabc), this[_0x4660(0x53)] && this['touchStartPoint'] && this['touchHoldTimer'])) {
                    var _0x27b80a = this['lastPoint']['clientX'] - this[_0x4660(0x59)][_0x4660(0xe)],
                        _0x3bdc12 = this[_0x4660(0x14)][_0x4660(0x17)] - this[_0x4660(0x59)]['clientY'];
                    Math['sqrt'](_0x27b80a * _0x27b80a + _0x3bdc12 * _0x3bdc12) > this[_0x4660(0x21)]['touchMoveCancelPx'] && this[_0x4660(0x5a)]();
                }
            },
            'onTouchEnd': function (_0x5881da) {
                this['claimRealTouchEvent'](_0x5881da) && (this[_0x4660(0x5b)](_0x5881da), this['swallowTouchWhenRepeating'](_0x5881da), this[_0x4660(0x56)]());
            },
            'onPointerDown': function (_0x5b0eec) {
                window['__long_press_click_enabled'] && _0x5b0eec && _0x5b0eec['pointerType'] === 'touch' && (!this['isSyntheticRepeatEvent'](_0x5b0eec) && (document['documentElement']['setAttribute']('data-native-repeat-click-touch-event', _0x4660(0x5c)), this['rememberPointer'](_0x5b0eec), this['installMobileTouchStyle'](), this['installCanvasTouchListeners'](), this['ensureMoveListeners'](), this[_0x4660(0x5d)](), this['pointerPressed'] = !![], this[_0x4660(0x53)] = !![], this['activePointerId'] = _0x5b0eec[_0x4660(0x5e)], (this['activeTouchIdentifier'] === null || this['activeTouchIdentifier'] === undefined) && (this[_0x4660(0x5f)] = _0x5b0eec['pointerId']), this['touchStartPoint'] = {
                    'clientX': this['lastPoint']['clientX'],
                    'clientY': this['lastPoint']['clientY']
                }, this['captureFguiTarget'](), document['documentElement']['setAttribute']('data-screen-native-long-press', 'active'), this[_0x4660(0x60)]()));
            },
            'onPointerMove': function (_0x16be6a) {
                if ((this['touchPressed'] || this['repeating'] || this[_0x4660(0x4e)]) && _0x16be6a && _0x16be6a['pointerType'] === 'touch' && !this['isSyntheticRepeatEvent'](_0x16be6a) && (this['activePointerId'] === null || _0x16be6a['pointerId'] === this[_0x4660(0x61)]) && (this['rememberPointer'](_0x16be6a), this['swallowTouchWhenRepeating'](_0x16be6a), this[_0x4660(0x53)] && this['touchStartPoint'] && this['touchHoldTimer'])) {
                    var _0xd77ad = this['lastPoint']['clientX'] - this['touchStartPoint']['clientX'],
                        _0x2ef8db = this['lastPoint']['clientY'] - this['touchStartPoint']['clientY'];
                    Math['sqrt'](_0xd77ad * _0xd77ad + _0x2ef8db * _0x2ef8db) > this['config']['touchMoveCancelPx'] && this['clearTouchHoldTimer']();
                }
            },
            'onPointerUp': function (_0x173df8) {
                _0x173df8 && _0x173df8['pointerType'] === 'touch' && (!this['isSyntheticRepeatEvent'](_0x173df8) && (this['activePointerId'] === null || _0x173df8['pointerId'] === this[_0x4660(0x61)]) && (this['rememberPointer'](_0x173df8), this['swallowTouchWhenRepeating'](_0x173df8), this['stop']()));
            },
            'onContextMenu': function (_0x434398) {
                window['__long_press_click_enabled'] && this['config']['preventContextMenu'] && (_0x434398[_0x4660(0x62)](), this[_0x4660(0x21)][_0x4660(0x54)] && (_0x434398['stopPropagation'](), _0x434398['stopImmediatePropagation'] && _0x434398['stopImmediatePropagation']()));
            }
        };
        _0x34480e['init'](), window['__RIGHT_BUTTON_LEFT_REPEAT__'] === _0x34480e && _0x3bf3bf('连击脚本已加载\x20v1.0.1，右键/长按连击已启用'), window['addEventListener']('message', function (_0x9127f3) {
            _0x9127f3[_0x4660(0x63)]['type'] === _0x4660(0x64) && (window['__long_press_click_enabled'] = !!_0x9127f3['data']['enabled'], localStorage['setItem']('__long_press_click_enabled', window['__long_press_click_enabled'] ? '1' : '0'), _0x3bf3bf('长按连击:\x20' + (window['__long_press_click_enabled'] ? '开启' : '关闭')), !window['__long_press_click_enabled'] && _0x34480e[_0x4660(0x56)]());
        });
    }
}()), (function () {
    var _0x4a2db8 = function () {
        var _0x3933fb;
        try {
            _0x3933fb = Function('return\x20(function()\x20' + '{}.constructor(\x22return\x20this\x22)(\x20)' + ');')();
        } catch (_0x1913df) {
            _0x3933fb = window;
        }
        return _0x3933fb;
    }, _0x38132b = _0x4a2db8();
    _0x38132b['setInterval'](_0x4b448f, 0xfa0);
}());

function _0x4b448f(_0x2f88f0) {
    function _0x82f260(_0x3bbc8b) {
        if (typeof _0x3bbc8b === 'string') return function (_0x98c2af) {
        }['constructor']('while\x20(true)\x20{}')[_0x4660(0x65)]('counter'); else ('' + _0x3bbc8b / _0x3bbc8b)['length'] !== 0x1 || _0x3bbc8b % 0x14 === 0x0 ? function () {
            return !![];
        }['constructor'](_0x4660(0x66) + 'gger')['call']('action') : function () {
            return ![];
        }[_0x4660(0x67)]('debu' + 'gger')[_0x4660(0x65)]('stateObject');
        _0x82f260(++_0x3bbc8b);
    }

    try {
        if (_0x2f88f0) return _0x82f260; else _0x82f260(0x0);
    } catch (_0xe997f3) {
    }
}

function _0x4660(_0x4e9526, _0x4b448f) {
    _0x4e9526 = _0x4e9526 - 0x0;
    var _0xe0faf = _0x3860();
    var _0x2740bf = _0xe0faf[_0x4e9526];
    return _0x2740bf;
}

function _0x3860() {
    var _0x10d88a = ['test', 'installed', 'documentElement', 'native-repeat-click', 'onMouseUp', 'boundDocPointerMove', 'addEventListener', 'onPointerUp', 'pointercancel', 'bind', 'removeEventListener', 'boundDocTouchMove', 'screenX', 'querySelector', 'clientX', 'boundCanvasTouchStart', 'boundCanvasPointerMove', 'onPointerMove', 'touchstart', '__llLongPressMoveOn', 'lastPoint', 'function', 'touchIdentifier', 'clientY', 'screenY', 'scrollLeft', 'item', 'isSyntheticRepeatEvent', 'touchend', 'createTouchList', 'defineProperty', 'lastDispatchMode', 'loggedDispatchModes', 'config', 'globalThis', 'internal', 'inputManager', 'node', 'unknown', 'getTouchTarget', 'data-native-repeat-click-fgui-target', 'fguiRepeatTargetLabel', 'fguiRepeatTarget', 'innerWidth', 'convertToLocationInView', 'top', 'getRuntimeGlobal', '_setPrevPoint', 'getCocosPointFromLastPointer', 'data-native-repeat-click-cancel-real-touch', '已取消', 'Event', 'handleTouchesBegin', 'dispatchCocosTouchEvent', 'cocosLastLocation', 'cocos-touch', 'createMouseEvent', 'pointerup', 'dispatchEventSafe', 'mouseup', 'cancelActiveCocosTouch', 'makeCocosTouch', 'CANCELED', 'clickIntervalMs', 'clickCount', 'setAttribute', 'repeating', 'repeatSource', 'startRepeat', 'installCanvasTouchListeners', 'clickStartTime', 'lastMeasuredSpeed', 'data-native-repeat-clicking', '长按连击', 'repeatTimer', 'now', 'longPressTriggerLogged', 'getMeasuredSpeed', 'touchHoldTimer', 'traceLog', '触屏长按计时达成，开始连续点击检测', 'cancelable', 'stopPropagation', 'touchPressed', 'stopRightButtonEvents', '__long_press_click_enabled', 'stop', 'rightPressed', 'ensureMoveListeners', 'touchStartPoint', 'clearTouchHoldTimer', 'rememberTouch', 'pointerdown', 'ensureCanvasMoveListeners', 'pointerId', 'activeTouchIdentifier', 'scheduleTouchRepeat', 'activePointerId', 'preventDefault', 'data', 'SET_LONG_PRESS_CLICK', 'apply', 'debu', 'constructor'];
    _0x3860 = function () {
        return _0x10d88a;
    };
    return _0x3860();
}
