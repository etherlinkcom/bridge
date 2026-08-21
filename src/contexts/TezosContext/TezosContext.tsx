/**
 * Some parts of this file are derived from or inspired by the following:
 * [Astro Ninja](https://github.com/trilitech/astro-ninja.git)
 *
 * Original Author: TriliTech
 * Original License: Unlicensed
 *
 * Modifications were made to the original file for integration into this project.
 * All modifications are licensed under: MIT
 */

import { createContext, useContext, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { setCookie } from "cookies-next";
import { NetworkType } from "@airgap/beacon-types";

import { connectBeacon } from "@/lib/beacon/beacon";
import { WalletApi } from "@/lib/beacon/beacon-types";

interface ConnectionContextType extends Partial<WalletApi> {
  connect: () => Promise<void>;
  network: NetworkType;
  setNetwork: (network: NetworkType) => Promise<void>;
}

const ConnectionContext = createContext<ConnectionContextType | null>(null);

export const ConnectionProvider = ({ children }: { children: ReactNode }) => {
  const [wallet, setWallet] = useState<WalletApi | undefined>();
  const [network, setNetworkState] = useState<NetworkType>(
    NetworkType.GHOSTNET,
  );

  const setWalletCookie = (address: string | undefined): void => {
    setCookie("viewer-address", address, {
      maxAge: 60 * 60 * 24 * 30,
    });
  };

  const disconnect = async (): Promise<void> => {
    const activeWallet = wallet;
    setWallet(undefined);
    setWalletCookie(undefined);
    await activeWallet?.disconnect();
  };

  useEffect(() => {
    let cancelled = false;

    void connectBeacon(false, network)
      .then((nextWallet) => {
        if (!cancelled) {
          setWallet(nextWallet);
        }
      })
      .catch(() => {
        if (!cancelled) {
          console.info("No existing Beacon connection was found.");
        }
      });

    return () => {
      cancelled = true;
    };
  }, [network]);

  useEffect(() => {
    setWalletCookie(wallet?.address);
  }, [wallet?.address]);

  const connect = async (): Promise<void> => {
    try {
      const connectedWallet = await connectBeacon(true, network);
      setWallet(connectedWallet);
    } catch (error: unknown) {
      await disconnect();
      const reason =
        error instanceof Error ? error.message : "Unknown connection error";
      throw new Error(
        `Error connecting to wallet. Please try again later: ${reason}`,
      );
    }
  };

  return (
    <ConnectionContext.Provider
      value={{
        connect,
        ...wallet,
        disconnect,
        network,
        setNetwork: async (newNetwork: NetworkType): Promise<void> => {
          await disconnect();
          setNetworkState(newNetwork);
        },
      }}
    >
      {children}
    </ConnectionContext.Provider>
  );
};

/**
 * Provides access to the active wallet connection and network controls.
 */
export const useConnection = (): ConnectionContextType => {
  const context = useContext(ConnectionContext);
  if (!context) {
    throw new Error("Wallet context is not initialized.");
  }
  return context;
};
