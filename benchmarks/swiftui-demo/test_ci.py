"""Exercise the acceptance runner without starting an app or simulator."""
import os
from pathlib import Path
import subprocess
import tempfile
import unittest
from unittest.mock import call, patch

import ci


def report(passed=36, failed=0, skipped=0):
    return dict(passedTests=passed, failedTests=failed, skippedTests=skipped,
                totalTestCount=passed + failed + skipped)


class InteractionTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.start(patch.object(ci, 'RESULTS', Path(directory.name)))
        self.start(patch.dict(os.environ, {'JOLT_SWIFT_UI_PASSES': '3'}))
        self.start(patch('builtins.print'))
        self.run_command = self.start(patch.object(ci, 'run'))
        self.read = self.start(patch.object(ci, 'read', return_value=report()))

    def start(self, patcher):
        self.addCleanup(patcher.stop)
        return patcher.start()

    def test_three_full_passes_share_one_build_and_keep_separate_evidence(self):
        ci.interact('macos', 'JoltSwiftUIMac', 'platform=macOS')
        commands = [entry.args for entry in self.run_command.call_args_list]
        self.assertEqual([args[-1] for args in commands],
                         ['test', 'test-without-building', 'test-without-building'])
        self.assertEqual(len({args[args.index('-derivedDataPath') + 1] for args in commands}), 1)
        for index, args in enumerate(commands, 1):
            self.assertNotIn('-only-testing', ' '.join(args))
            self.assertNotIn('-retry-tests-on-failure', args)
            bundle = str(ci.RESULTS / f'macos-{index}.xcresult')
            self.assertEqual(args[args.index('-resultBundlePath') + 1], bundle)
            self.assertEqual(self.read.call_args_list[index - 1].args[-1], bundle)

    def test_normal_run(self):
        del os.environ['JOLT_SWIFT_UI_PASSES']
        self.read.return_value = report(passed=39)
        ci.interact('ios', 'JoltSwiftUIDemo', 'platform=iOS Simulator,id=reserved')
        self.run_command.assert_called_once()
        self.assertEqual(self.read.call_args.args[-1], str(ci.RESULTS / 'ios.xcresult'))

    def test_failed_pass_stops_validation(self):
        self.run_command.side_effect = [None, subprocess.CalledProcessError(65, 'xcodebuild')]
        with self.assertRaises(subprocess.CalledProcessError):
            ci.interact('macos', 'JoltSwiftUIMac', 'platform=macOS')
        self.assertEqual(self.run_command.call_count, 2)
        self.read.assert_called_once()

    def test_empty_incomplete_or_inconsistent_report_fails_even_if_xcode_returns_success(self):
        for bad in [report(passed=0), report(passed=34), report(failed=1), report(skipped=1)]:
            with self.subTest(report=bad):
                self.read.side_effect = [report(), bad]
                with self.assertRaises(RuntimeError):
                    ci.interact('macos', 'JoltSwiftUIMac', 'platform=macOS')

    def test_invalid_pass_count_cannot_disable_tests(self):
        os.environ['JOLT_SWIFT_UI_PASSES'] = '0'
        with self.assertRaises(ValueError):
            ci.interact('macos', 'JoltSwiftUIMac', 'platform=macOS')
        self.run_command.assert_not_called()


class SimulatorTests(unittest.TestCase):
    @patch.dict(os.environ, {'CI': 'true', 'RUNNER_ENVIRONMENT': 'self-hosted',
                             'JOLT_CI_IPHONE': 'reserved'})
    @patch.object(ci, 'read', return_value={'devices': {
        'com.apple.CoreSimulator.SimRuntime.iOS-27-0': [
            {'name': 'personal', 'udid': 'other'}, {'name': 'reserved', 'udid': 'mine'}]}})
    @patch.object(ci.subprocess, 'run')
    @patch.object(ci, 'interact', side_effect=RuntimeError('failed'))
    def test_self_hosted_failure_only_shuts_down_reserved_phone(self, interact, run, read):
        with self.assertRaisesRegex(RuntimeError, 'failed'):
            ci.main(['ios'])
        self.assertEqual(interact.call_args.args[2], 'platform=iOS Simulator,id=mine')
        self.assertIn('SWIFT_ACTIVE_COMPILATION_CONDITIONS=$(inherited) JOLT_CI_SIMULATOR',
                      interact.call_args.args)
        self.assertEqual([entry.args[0][:3] for entry in run.call_args_list], [
            ('ruby', 'benchmarks/swiftui-demo/project.rb'),
            ('xcrun', 'simctl', 'bootstatus'),
            ['xcrun', 'simctl', 'shutdown'],
        ])
        self.assertEqual(run.call_args, call(['xcrun', 'simctl', 'shutdown', 'mine'], check=False))

    @patch.dict(os.environ, {'RUNNER_ENVIRONMENT': 'github-hosted'})
    @patch.object(ci, 'create_iphone', return_value='disposable')
    @patch.object(ci.subprocess, 'run')
    @patch.object(ci, 'interact', side_effect=RuntimeError('failed'))
    def test_hosted_failure_removes_only_the_disposable_phone(self, interact, run, create):
        with self.assertRaisesRegex(RuntimeError, 'failed'):
            ci.main(['ios'])
        self.assertEqual(run.call_args_list[-2:], [
            call(['xcrun', 'simctl', 'shutdown', 'disposable'], check=False),
            call(['xcrun', 'simctl', 'delete', 'disposable'], check=False),
        ])
