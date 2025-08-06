import { sendEmail } from '../utils/email.js';
import { AppError } from '../utils/errors.js';

export const sendContactEmail = async (req, res) => {
    try {
        const { name, email, subject, message } = req.body;

        // Validation
        if (!name || !email || !subject || !message) {
            throw new AppError('All fields are required', 400);
        }

        // Construct email content
        const emailText = `
            Name: ${name}
            Email: ${email}
            Subject: ${subject}
            Message: ${message}
        `;

        // Use your email utility
        await sendEmail(
            process.env.COMPANY_EMAIL,  // Recipient
            `New Contact Submission: ${subject}`,
            emailText
        );

        res.status(200).json({
            success: true,
            message: 'Your message has been sent successfully!'
        });
    } catch (error) {
        throw new AppError(error.message || 'Failed to send message. Please try again later.', 500);
    }
};