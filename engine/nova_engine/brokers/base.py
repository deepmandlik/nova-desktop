from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass


class BrokerError(Exception):
    pass


@dataclass
class Fill:
    broker_order_id: str
    status: str  # submitted | filled | rejected
    filled_qty: float = 0.0
    avg_price: float | None = None
    reason: str | None = None


class BrokerAdapter(ABC):
    name = "base"
    capabilities: dict = {}

    def __init__(self, config: dict):
        self.config = config

    @abstractmethod
    def session_status(self) -> str: ...

    @abstractmethod
    def positions(self) -> list[dict]: ...

    @abstractmethod
    def cash(self) -> float: ...

    @abstractmethod
    def place(self, symbol: str, side: str, qty: float, limit_price: float | None, stop: float | None) -> Fill: ...

    def cancel(self, broker_order_id: str) -> None:
        raise BrokerError("cancel not supported")
