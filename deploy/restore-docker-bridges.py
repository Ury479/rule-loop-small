#!/usr/bin/env python3
"""Restore RuleLoop bridge gateways after provider cloud-init network resets."""

import argparse
import fcntl
import ipaddress
import json
import subprocess

NETWORKS = ("ruleloop-app_default", "ruleloop-hermes-review-private")


def read_json(*command):
    return json.loads(subprocess.check_output(command, text=True))


def plan(networks, read_link):
    """Validate every interface before making any network change."""
    changes = []
    if {network["Name"] for network in networks} != set(NETWORKS):
        raise ValueError("Expected both RuleLoop networks")
    for network in networks:
        if network["Driver"] != "bridge":
            raise ValueError("Only Docker bridge networks are supported")
        bridge = "br-" + network["Id"][:12]
        configured = network.get("Options", {}).get("com.docker.network.bridge.name")
        if configured and configured != bridge:
            raise ValueError("Refusing a custom bridge name")
        configs = [c for c in network["IPAM"]["Config"]
                   if ipaddress.ip_network(c["Subnet"]).version == 4]
        if len(configs) != 1:
            raise ValueError("Expected one IPv4 subnet per bridge")
        subnet = ipaddress.ip_network(configs[0]["Subnet"])
        gateway = ipaddress.ip_address(configs[0]["Gateway"])
        if gateway not in subnet or not subnet.is_private:
            raise ValueError("Refusing an invalid or public gateway")
        link = read_link(bridge)
        if link["ifname"] != bridge or link.get("linkinfo", {}).get("info_kind") != "bridge":
            raise ValueError("Target is not the expected bridge interface")
        expected = f"{gateway}/{subnet.prefixlen}"
        current = {f'{a["local"]}/{a["prefixlen"]}' for a in link["addr_info"]
                   if a["family"] == "inet"}
        if current and current != {expected}:
            raise ValueError(f"Refusing conflicting IPv4 configuration on {bridge}")
        if not current:
            changes.append((network["Name"], bridge, expected))
    return changes


def restore(args):
    networks = read_json("docker", "network", "inspect", *NETWORKS)
    changes = plan(networks, lambda name: read_json("ip", "-j", "-d", "address", "show", "dev", name)[0])
    for name, bridge, address in changes:
        print(f'{"Would restore" if args.dry_run else "Restoring"} {name}: {bridge} {address}', flush=True)
        if not args.dry_run:
            subprocess.run(["ip", "address", "add", address, "dev", bridge], check=True)
    if not changes:
        print("RuleLoop bridge gateways already match Docker IPAM; no changes")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()
    with open("/run/lock/ruleloop-bridge-restore.lock", "a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        restore(args)


if __name__ == "__main__":
    main()
