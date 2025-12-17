import unittest
import sys
from pathlib import Path
import logging

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

def run_tests():
    """Run all tests in the tests directory."""
    try:
        # Discover and run all tests
        test_loader = unittest.TestLoader()
        test_suite = test_loader.discover(
            start_dir=str(Path(__file__).parent),
            pattern='test_*.py'
        )
        
        # Run the tests with detailed output
        test_runner = unittest.TextTestRunner(verbosity=2)
        logger.info("Starting test suite...")
        result = test_runner.run(test_suite)
        
        # Log results
        logger.info(f"Tests run: {result.testsRun}")
        logger.info(f"Failures: {len(result.failures)}")
        logger.info(f"Errors: {len(result.errors)}")
        
        # Return appropriate exit code
        return 0 if result.wasSuccessful() else 1
        
    except Exception as e:
        logger.error(f"Error running tests: {str(e)}")
        return 1

if __name__ == '__main__':
    sys.exit(run_tests()) 