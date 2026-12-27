# Capture Failed

Capture failed: The browser did not finish starting within 30000 ms.
Chrome exited with code 2147483651 when launched on its own.
stderr:
[12604:25440:1218/231225.391:ERROR:components\password_manager\core\browser\password_store\login_database_async_helper.cc:106] Encryption is not available.
[12604:20292:1218/231225.474:ERROR:content\browser\gpu\gpu_process_host.cc:996] GPU process exited unexpectedly: exit_code=-1073741790
[12604:20292:1218/231225.505:ERROR:content\browser\gpu\gpu_process_host.cc:996] GPU process exited unexpectedly: exit_code=-1073741790
[12604:20292:1218/231225.527:ERROR:content\browser\gpu\gpu_process_host.cc:996] GPU process exited unexpectedly: exit_code=-1073741790
[12604:20292:1218/231225.550:ERROR:content\browser\gpu\gpu_process_host.cc:996] GPU process exited unexpectedly: exit_code=-1073741790
[12604:20292:1218/231225.569:ERROR:content\browser\gpu\gpu_process_host.cc:996] GPU process exited unexpectedly: exit_code=-1073741790
[12604:20292:1218/231225.588:ERROR:content\browser\gpu\gpu_process_host.cc:996] GPU process exited unexpectedly: exit_code=-1073741790
[12604:20292:1218/231225.588:FATAL:content\browser\gpu\gpu_data_manager_impl_private.cc:416] GPU process isn't usable. Goodbye.

URL: http://127.0.0.1:5173/home

## What to try

- Re-run with a longer timeout: `--timeout 60000`
- The site may block headless browsers (anti-bot protection)
- Try capturing a different page on the same domain
