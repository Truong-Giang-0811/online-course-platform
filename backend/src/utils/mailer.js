import nodemailer from "nodemailer";

// Gửi mail qua Gmail SMTP bằng App Password (SMTP_USER, SMTP_PASS trong .env).
let transporter = null;

const getTransporter = () => {
  if (!process.env.SMTP_USER || !process.env.SMTP_PASS) return null;
  transporter ??= nodemailer.createTransport({
    host: process.env.SMTP_HOST || "smtp.gmail.com",
    port: Number(process.env.SMTP_PORT || 465),
    secure: Number(process.env.SMTP_PORT || 465) === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
  return transporter;
};

const SUBJECTS = {
  verify_email: "Mã xác thực email CGNdemy",
  reset_password: "Mã đặt lại mật khẩu CGNdemy",
};

const INTROS = {
  verify_email: "Mã xác thực email của bạn là",
  reset_password: "Mã đặt lại mật khẩu của bạn là",
};

export const sendOtpEmail = async (to, code, purpose) => {
  const mailer = getTransporter();

  if (!mailer) {
    // shortcut: chưa cấu hình SMTP thì in mã ra console để chạy thử trên máy; production phải đặt SMTP_USER/SMTP_PASS.
    console.warn(`[Mail] Chưa cấu hình SMTP — mã ${purpose} cho ${to}: ${code}`);
    return;
  }

  await mailer.sendMail({
    from: process.env.MAIL_FROM || `CGNdemy <${process.env.SMTP_USER}>`,
    to,
    subject: SUBJECTS[purpose],
    text: `${INTROS[purpose]}: ${code}\nMã có hiệu lực trong 10 phút. Không chia sẻ mã này cho bất kỳ ai.\nNếu bạn không yêu cầu, hãy bỏ qua email này.`,
    html: `<p>${INTROS[purpose]}:</p><p style="font-size:28px;font-weight:bold;letter-spacing:6px">${code}</p><p>Mã có hiệu lực trong 10 phút. Không chia sẻ mã này cho bất kỳ ai.</p><p>Nếu bạn không yêu cầu, hãy bỏ qua email này.</p>`,
  });
};
