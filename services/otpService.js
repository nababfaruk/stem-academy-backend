const nodemailer = require('nodemailer');
const twilio = require('twilio');
const otpGenerator = require('otp-generator');

// Basic nodemailer configuration
const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST || 'smtp.ethereal.email',
    port: process.env.SMTP_PORT || 587,
    auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
    },
});

// OTP.dev API parameters
const GETOTP_API_KEY = process.env.GETOTP_API_KEY;
const GETOTP_DEV_ID = process.env.GETOTP_DEV_ID;

const generateOTP = () => {
    return otpGenerator.generate(6, { digits: true, lowerCaseAlphabets: false, upperCaseAlphabets: false, specialChars: false });
};

const sendEmailOTP = async (email, otp) => {
    try {
        if (!process.env.SMTP_USER) {
            console.log(`[MOCK EMAIL] To: ${email} | OTP: ${otp}`);
            return true;
        }
        await transporter.sendMail({
            from: '"STEM Academy" <noreply@stemacademy.com>',
            to: email,
            subject: 'Your Login OTP for STEM Academy',
            text: `Your OTP is ${otp}. It will expire in 10 minutes.`,
            html: `<div style="font-family: sans-serif; padding: 20px;">
                    <h2>STEM Academy Verification</h2>
                    <p>Your one-time password is:</p>
                    <h1 style="color: #4f46e5; letter-spacing: 5px;">${otp}</h1>
                    <p>This code will expire in 10 minutes.</p>
                   </div>`
        });
        return true;
    } catch (error) {
        console.error("Email OTP Error: ", error);
        return false;
    }
};

const sendSmsOTP = async (phone, otp) => {
    try {
        if (!GETOTP_API_KEY) {
            console.log(`[MOCK SMS] To: ${phone} | OTP: ${otp}`);
            return true;
        }

        // Format Indian number to E.164 dynamically for API transmission
        let formattedPhone = phone.trim();
        if (!formattedPhone.startsWith('+')) {
            formattedPhone = `+91${formattedPhone}`;
        }

        const response = await fetch("https://api.otp.dev/v1/verifications", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "X-OTP-Key": GETOTP_API_KEY
            },
            body: JSON.stringify({
                channel: "sms",
                phone: formattedPhone,
                code: otp.toString(),
                template: GETOTP_DEV_ID // Used as the dev ID / channel ID pattern mapping
            })
        });

        const result = await response.json();

        if (!response.ok) {
            console.error("SMS OTP Error from otp.dev: ", result);
            return false;
        }

        console.log(`✅ Real SMS dispatched via GetOTP to ${formattedPhone}`);
        return true;
    } catch (error) {
        console.error("SMS OTP Critical Error: ", error.message || error);
        return false;
    }
};

module.exports = {
    generateOTP,
    sendEmailOTP,
    sendSmsOTP
};
