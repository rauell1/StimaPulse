# StimaPulse Push-on-Upload ClamAV Scanner (Oracle Cloud Always Free)

Zero-polling ClamAV HTTP scanner designed for **Oracle Cloud Always Free (Ampere A1 ARM)** or any small Linux VM with >= 2 GB RAM.

StimaPulse pushes uploaded files directly to `POST /scan` **only when a user uploads a file** — zero polling and **0 ms** idle Cloudflare Worker CPU.

## 1. Create an Oracle Cloud Always Free VM
1. In Oracle Cloud Console -> **Compute -> Instances -> Create Instance**.
2. Image: **Ubuntu 24.04 Minimal** (or 22.04).
3. Shape: **VM.Standard.A1.Flex (Always Free-eligible)** -> **2 OCPU, 4 GB RAM** (ClamAV uses ~1.5 GB RAM; you get up to 4 OCPU / 24 GB RAM free).
4. In the instance's VCN Subnet **Security List**, add Ingress Rules for TCP ports **80** and **443** from `0.0.0.0/0`.
5. In Cloudflare DNS for `stimapulse.com`, add an **A record** (DNS-only / grey cloud):
   - Name: `scanner` (`scanner.stimapulse.com`)
   - IPv4: your Oracle Cloud VM public IP

## 2. Install Docker & Start the Scanner on the VM
SSH into your Ubuntu VM and run:

```bash
sudo apt-get update && sudo apt-get install -y docker.io docker-compose-v2
sudo ufw allow 80/tcp && sudo ufw allow 443/tcp || true
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT

git clone https://github.com/rauell1/StimaPulse.git
cd StimaPulse/services/clamav-http

# Generate a 64-char shared secret and write .env
TOKEN=$(openssl rand -hex 32)
printf "SCANNER_DOMAIN=scanner.stimapulse.com\nMALWARE_SCAN_HTTP_TOKEN=%s\n" "$TOKEN" > .env
echo "SAVE THIS TOKEN FOR CLOUDFLARE: $TOKEN"

sudo docker compose up -d --build
```

Wait ~90 seconds on first boot for ClamAV to download virus definitions, then verify:

```bash
curl -s https://scanner.stimapulse.com/health
# Expected: {"status":"ok","engine":"ClamAV ..."}
```

## 3. Connect StimaPulse on Cloudflare Workers
In **Cloudflare Dashboard -> Workers & Pages -> `stimapulse` -> Settings -> Variables and Secrets**, add two secrets:

1. `MALWARE_SCAN_HTTP_URL` = `https://scanner.stimapulse.com`
2. `MALWARE_SCAN_HTTP_TOKEN` = `<the 64-char token printed above>`

That's it! Every new upload in StimaPulse will be scanned on-demand by your Oracle Cloud ClamAV instance, with zero polling and zero idle Worker CPU.
