require("dotenv").config();
const nodemailer = require("nodemailer");
 
const transporter = nodemailer.createTransport({         //creates a email connection
    service: "gmail",
    auth:{
        user: process.env.EMAIL_USER,
        pass:process.env.EMAIL_PASS
    }
});

// SEND EMAIL TO EMPLOYEE
async function sendEmail(to, subject, text, html) {
    try {
        const mailOptions = {
            from: process.env.EMAIL_USER,
            to: to,
            subject: subject,
            text: text,
            html: html
        };

        const info = await transporter.sendMail(mailOptions);

        console.log("Email sent successfully", info.messageId);
        return info;

    } catch (error) {
        console.log("Email sending failed", error);
        throw error;
    }
}

module.exports = { sendEmail };