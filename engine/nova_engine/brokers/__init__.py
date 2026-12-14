from .base import BrokerAdapter, BrokerError, Fill
from .paper import PaperBroker

__all__ = ["BrokerAdapter", "BrokerError", "Fill", "PaperBroker", "get_adapter"]


def get_adapter(broker: str, config: dict) -> BrokerAdapter:
    if broker == "paper":
        return PaperBroker(config)
    if broker == "alpaca":
        from .alpaca import AlpacaBroker

        return AlpacaBroker(config)
    if broker == "ibkr":
        from .ibkr import IbkrClientPortal

        return IbkrClientPortal(config)
    raise BrokerError(f"unknown broker {broker}")
