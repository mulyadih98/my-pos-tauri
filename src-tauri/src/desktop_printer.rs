use std::process::Command;

#[cfg(target_os = "windows")]
mod win_raw_print {
    use std::ffi::{c_void, OsStr};
    use std::os::windows::ffi::OsStrExt;

    #[repr(C)]
    struct DocInfo1W {
        p_doc_name: *const u16,
        p_output_file: *const u16,
        p_datatype: *const u16,
    }

    #[link(name = "winspool")]
    extern "system" {
        fn OpenPrinterW(
            p_printer_name: *const u16,
            ph_printer: *mut *mut c_void,
            p_default: *const c_void,
        ) -> i32;
        fn StartDocPrinterW(
            h_printer: *mut c_void,
            level: u32,
            p_doc_info: *const DocInfo1W,
        ) -> u32;
        fn StartPagePrinter(h_printer: *mut c_void) -> i32;
        fn WritePrinter(
            h_printer: *mut c_void,
            p_buf: *const c_void,
            cb_buf: u32,
            pc_written: *mut u32,
        ) -> i32;
        fn EndPagePrinter(h_printer: *mut c_void) -> i32;
        fn EndDocPrinter(h_printer: *mut c_void) -> i32;
        fn ClosePrinter(h_printer: *mut c_void) -> i32;
    }

    fn to_wide_null(s: &str) -> Vec<u16> {
        OsStr::new(s)
            .encode_wide()
            .chain(std::iter::once(0))
            .collect()
    }

    pub fn print_raw(printer_name: &str, data: &[u8]) -> Result<(), String> {
        let name_w = to_wide_null(printer_name);
        let doc_name_w = to_wide_null("MY POS Struk");
        let datatype_w = to_wide_null("RAW");

        let mut h_printer: *mut c_void = std::ptr::null_mut();
        unsafe {
            if OpenPrinterW(name_w.as_ptr(), &mut h_printer, std::ptr::null()) == 0
                || h_printer.is_null()
            {
                return Err(format!(
                    "Gagal membuka printer Windows '{}'. Pastikan printer menyala dan namanya sesuai.",
                    printer_name
                ));
            }

            let doc_info = DocInfo1W {
                p_doc_name: doc_name_w.as_ptr(),
                p_output_file: std::ptr::null(),
                p_datatype: datatype_w.as_ptr(),
            };

            let job_id = StartDocPrinterW(h_printer, 1, &doc_info);
            if job_id == 0 {
                ClosePrinter(h_printer);
                return Err("Gagal memulai dokumen cetak Windows (StartDocPrinterW).".to_string());
            }

            if StartPagePrinter(h_printer) == 0 {
                EndDocPrinter(h_printer);
                ClosePrinter(h_printer);
                return Err("Gagal memulai halaman cetak Windows (StartPagePrinter).".to_string());
            }

            let mut written: u32 = 0;
            let ok = WritePrinter(
                h_printer,
                data.as_ptr() as *const c_void,
                data.len() as u32,
                &mut written,
            );

            EndPagePrinter(h_printer);
            EndDocPrinter(h_printer);
            ClosePrinter(h_printer);

            if ok == 0 {
                return Err("Gagal mengirim data ESC/POS ke printer Windows.".to_string());
            }
        }
        Ok(())
    }
}

#[tauri::command]
pub fn list_desktop_printers() -> Result<Vec<String>, String> {
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;

        let output = Command::new("powershell")
            .args([
                "-NoProfile",
                "-NonInteractive",
                "-Command",
                "Get-Printer | Select-Object -ExpandProperty Name",
            ])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
            .map_err(|e| format!("Gagal membaca daftar printer Windows: {}", e))?;

        let stdout = String::from_utf8_lossy(&output.stdout);
        let printers: Vec<String> = stdout
            .lines()
            .map(|l| l.trim().to_string())
            .filter(|l| !l.is_empty())
            .collect();
        return Ok(printers);
    }

    #[cfg(any(target_os = "linux", target_os = "macos"))]
    {
        let output = Command::new("lpstat")
            .arg("-e")
            .output()
            .map_err(|e| format!("Gagal membaca daftar printer CUPS: {}", e))?;

        let stdout = String::from_utf8_lossy(&output.stdout);
        let printers: Vec<String> = stdout
            .lines()
            .map(|l| l.trim().to_string())
            .filter(|l| !l.is_empty())
            .collect();
        return Ok(printers);
    }

    #[allow(unreachable_code)]
    Ok(Vec::new())
}

#[tauri::command]
pub fn print_raw_desktop(printer_name: String, data: Vec<u8>) -> Result<(), String> {
    let trimmed = printer_name.trim();
    if trimmed.is_empty() {
        return Err("Nama printer belum dipilih.".to_string());
    }
    if data.is_empty() {
        return Err("Data cetak kosong.".to_string());
    }

    #[cfg(target_os = "windows")]
    {
        return win_raw_print::print_raw(trimmed, &data);
    }

    #[cfg(any(target_os = "linux", target_os = "macos"))]
    {
        use std::io::Write;
        use std::process::Stdio;

        let mut child = Command::new("lp")
            .args(["-d", trimmed, "-o", "raw"])
            .stdin(Stdio::piped())
            .stdout(Stdio::null())
            .stderr(Stdio::piped())
            .spawn()
            .map_err(|e| format!("Gagal menjalankan perintah lp: {}", e))?;

        if let Some(mut stdin) = child.stdin.take() {
            stdin
                .write_all(&data)
                .map_err(|e| format!("Gagal menulis data ke printer: {}", e))?;
        }

        let output = child
            .wait_with_output()
            .map_err(|e| format!("Gagal menunggu proses cetak: {}", e))?;
        if !output.status.success() {
            let err_str = String::from_utf8_lossy(&output.stderr);
            return Err(format!("Printer mengembalikan error: {}", err_str.trim()));
        }
        return Ok(());
    }

    #[allow(unreachable_code)]
    Err("Platform desktop tidak mendukung direct raw print.".to_string())
}
