# TestFileDownload

This Node.js site streams synthetic binary files from 500 MB to 200 GB and serves two sample CSV datasets.

## Open on an iPhone over Wi-Fi

1. Connect the computer and iPhone to the same Wi-Fi network.
2. In the project folder on the computer, run `npm run start:lan`.
3. Keep that terminal open. In Safari on the iPhone, enter the `http://` address printed under `On your local network`.

If Windows prompts for firewall access, allow Node.js on private networks for a network you trust. Some guest networks prevent devices from reaching one another.

For computer-only access, run `npm start` and open `http://127.0.0.1:3000`. Access over the internet requires hosting that runs the download server. GitHub Pages serves static files, so it cannot run the download routes.
