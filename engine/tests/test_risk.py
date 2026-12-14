from nova_engine.risk import BookState, Limits, OrderIntent, check_order, passed

ACCT = {"label": "Paper", "kind": "paper", "tradable": 1}


def book(**kw):
    return BookState(equity=100_000, last_price=100, **kw)


def test_small_buy_passes():
    assert passed(check_order(OrderIntent("X", "buy", 40, 100, 97), ACCT, Limits(), book()))


def test_nisa_locked_blocks():
    c = check_order(OrderIntent("X", "buy", 1, 100, 97), {**ACCT, "tradable": 0}, Limits(), book())
    assert not passed(c) and any(x.rule == "account_tradable" and not x.ok for x in c)


def test_position_cap():
    c = check_order(OrderIntent("X", "buy", 60, 100, 99), ACCT, Limits(), book())
    assert any(x.rule == "position_size" and not x.ok for x in c)


def test_risk_per_trade():
    c = check_order(OrderIntent("X", "buy", 40, 100, 70), ACCT, Limits(), book())
    assert any(x.rule == "risk_per_trade" and not x.ok for x in c)


def test_buy_needs_stop():
    assert not passed(check_order(OrderIntent("X", "buy", 1, 100, None), ACCT, Limits(), book()))


def test_live_account_needs_live_mode():
    assert not passed(check_order(OrderIntent("X", "buy", 1, 100, 97), {**ACCT, "kind": "live"}, Limits(), book()))


def test_daily_loss_halt():
    assert not passed(check_order(OrderIntent("X", "buy", 1, 100, 97), ACCT, Limits(), book(day_pnl=-2500)))


def test_price_sanity():
    assert not passed(check_order(OrderIntent("X", "buy", 1, 120, 117), ACCT, Limits(), book()))
