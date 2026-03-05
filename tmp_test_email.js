
const serviceID = 'service_jzx7jnw';
const templateID = 'template_jocxh3m';
const publicKey = 'W03PzAMwM8EoYEnPf';
const targetEmail = 'bbbbb30001000@gmail.com';

async function testEmailJS() {
    const data = {
        service_id: serviceID,
        template_id: templateID,
        user_id: publicKey,
        template_params: {
            to_email: targetEmail,
            otp_code: '123456',
            app_name: "برنامج اختبار المبيعات"
        }
    };

    console.log("Testing EmailJS API...");
    try {
        const response = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });

        const result = await response.text();
        if (response.ok) {
            console.log("SUCCESS: Email sent successfully!");
            console.log("Response:", result);
        } else {
            console.log("FAILED: EmailJS returned an error.");
            console.log("Status:", response.status);
            console.log("Error Detail:", result);
        }
    } catch (err) {
        console.error("ERROR: Network or Fetch failure.");
        console.error(err);
    }
}

testEmailJS();
